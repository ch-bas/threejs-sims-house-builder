import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { BASEBOARD_HEIGHT } from './baseboard';
import { disposeObject } from './builder-utils';
import { buildExportBuilding } from './building-export';
import { REVEAL_BOARD } from './reveals';
import { applyWallDisplay, buildRoom } from './room-builder';
import {
  CORNER_FOOT_HEIGHT,
  CORNER_HEAD_HEIGHT,
  CORNER_WALL_GAP,
  buildCornerGeometry,
  cornerFade,
  cornerGradient,
  cornerStrips,
  headGaps,
  isHeadStrip,
  runsBetween,
  setHeadStripsShown,
} from './room-corners';
import { clearTextureCaches } from './texture-lru';
import { setLowShellDetail } from './texture-settings';
import { computeWallOpenings, type WallOpening } from './wall-openings';
import type { RoomBuilderOptions } from './room-builder';
import type * as ThreeNS from 'three';

const door: WallOpening = { id: 'd', centerAlongWall: -1, bottomFromFloor: 0, width: 0.9, height: 2.05 };
const window: WallOpening = { id: 'w', centerAlongWall: 1.5, bottomFromFloor: 0.9, width: 1.2, height: 1.2 };
const tall: WallOpening = { id: 't', centerAlongWall: 1.5, bottomFromFloor: 0.2, width: 1, height: 2.6 };

afterEach(() => {
  setHeadStripsShown(false);
  setLowShellDetail(false);
  clearTextureCaches();
});

describe('runsBetween (#754)', () => {
  it('cuts a span out of a run, merges overlapping cuts and drops slivers', () => {
    expect(runsBetween(-3, 3, [])).toEqual([[-3, 3]]);
    expect(runsBetween(-3, 3, [[-1, 1]])).toEqual([[-3, -1], [1, 3]]);
    expect(runsBetween(-3, 3, [[0, 2], [-1, 1], [2.9, 4]])).toEqual([[-3, -1], [2, 2.9]]);
    // A sliver under a millimetre is no strip.
    expect(runsBetween(-3, 3, [[-2.9995, 3]])).toEqual([]);
    expect(runsBetween(-3, 3, [[-4, 4]])).toEqual([]);
  });
});

describe('cornerStrips (#754)', () => {
  const W = 8;
  const H = 3;

  it('runs a foot strip over the skirting, broken at a door and its lining, not under a window', () => {
    const strips = cornerStrips([door, window], W, H, { head: false, lined: true });
    expect(strips.every((s) => s.dark === 'bottom')).toBe(true);
    expect(strips).toHaveLength(2);
    for (const s of strips) {
      expect(s.y0).toBeCloseTo(-H / 2 + BASEBOARD_HEIGHT);
      expect(s.y1).toBeCloseTo(-H / 2 + BASEBOARD_HEIGHT + CORNER_FOOT_HEIGHT);
    }
    expect(strips[0]!.x1).toBeCloseTo(-1 - 0.45 - REVEAL_BOARD);
    expect(strips[1]!.x0).toBeCloseTo(-1 + 0.45 + REVEAL_BOARD);
    expect(strips[1]!.x1).toBeCloseTo(W / 2);
  });

  it('stops at the hole itself where nothing is lined (phones, Low)', () => {
    const strips = cornerStrips([door], W, H, { head: false, lined: false });
    expect(strips[0]!.x1).toBeCloseTo(-1.45);
  });

  it('adds a head strip under the ceiling only when asked, broken by an opening that reaches it', () => {
    const strips = cornerStrips([door, tall], W, H, { head: true, lined: true });
    const heads = strips.filter((s) => s.dark === 'top');
    expect(heads.length).toBe(2);
    for (const s of heads) {
      expect(s.y1).toBeCloseTo(H / 2);
      expect(s.y0).toBeCloseTo(H / 2 - CORNER_HEAD_HEIGHT);
    }
    // The 2.05 m door stays under the band; the tall window cuts it.
    expect(heads[0]!.x1).toBeCloseTo(1.5 - 0.5 - REVEAL_BOARD);
    expect(cornerStrips([door], W, H, { head: false, lined: true }).some((s) => s.dark === 'top')).toBe(false);
  });

  it('keeps the head strip off the foot strip on a low storey', () => {
    const strips = cornerStrips([], W, 0.6, { head: true, lined: true });
    const foot = strips.find((s) => s.dark === 'bottom')!;
    for (const s of strips.filter((h) => h.dark === 'top')) expect(s.y0).toBeGreaterThanOrEqual(foot.y1 - 1e-9);
  });
});

describe('headGaps (#754)', () => {
  // The north wall of an 8 x 6 house: centre (0, -3), facing +z into the room.
  const north = [0, -3] as const;
  const hole = (centerX: number, centerZ: number, width = 1, depth = 2, rotation = 0) => ({ centerX, centerZ, width, depth, rotation });

  it('opens the head strip along a stairwell that meets the wall', () => {
    expect(headGaps([hole(2, -2)], north, 0)).toEqual([[1.5, 2.5]]);
  });

  it('keeps it where the stairwell stands off the wall, and on the other walls', () => {
    expect(headGaps([hole(2, 0)], north, 0)).toEqual([]);
    // The south wall (turned half round), far from a hole by the north wall.
    expect(headGaps([hole(2, -2)], [0, 3], Math.PI)).toEqual([]);
  });

  it('counts a turned hole by its corners, along the wall', () => {
    const [[a, b]] = headGaps([hole(0, -2.2, 1, 2, Math.PI / 2)], north, 0) as [[number, number]];
    expect(a).toBeCloseTo(-1);
    expect(b).toBeCloseTo(1);
    // The east wall, centre (4, 0): a hole by it, 2 m along it.
    const east = headGaps([hole(3.5, 1, 1, 2)], [4, 0], -Math.PI / 2);
    expect(east).toHaveLength(1);
    expect(east[0]![1] - east[0]![0]).toBeCloseTo(2);
  });

  it('cuts the head strips there, never the foot strips', () => {
    const strips = cornerStrips([], 8, 3, { head: true, lined: true, headCuts: [[1.5, 2.5]] });
    expect(strips.filter((s) => s.dark === 'bottom')).toHaveLength(1);
    expect(strips.filter((s) => s.dark === 'top').map((s) => [s.x0, s.x1])).toEqual([[-4, 1.5], [2.5, 4]]);
  });
});

describe('corner geometry and gradient (#754)', () => {
  it('lies just off the wall face, dark edge at v = 0 for both kinds', () => {
    const geometry = buildCornerGeometry(THREE, [
      { x0: -1, x1: 1, y0: 0, y1: 0.3, dark: 'bottom' },
      { x0: -1, x1: 1, y0: 1, y1: 1.3, dark: 'top' },
    ])!;
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) expect(position.getZ(i)).toBeCloseTo(CORNER_WALL_GAP, 6);
    // Foot: bottom edge (y 0) dark; head: top edge (y 1.3) dark.
    expect(uv.getY(0)).toBe(0);
    expect(uv.getY(2)).toBe(1);
    expect(uv.getY(4)).toBe(1);
    expect(uv.getY(6)).toBe(0);
    expect(geometry.index!.count).toBe(12);
    expect(buildCornerGeometry(THREE, [])).toBeNull();
  });

  it('fades from full at the dark edge to nothing, without a step', () => {
    expect(cornerFade(0)).toBe(1);
    expect(cornerFade(1)).toBe(0);
    expect(cornerFade(0.5)).toBeLessThan(0.5);
    for (let v = 0; v < 1; v += 0.1) expect(cornerFade(v + 0.1)).toBeLessThan(cornerFade(v));
  });

  it('shares one gradient that a removal never frees, until the caches clear', () => {
    const a = cornerGradient(THREE);
    expect(cornerGradient(THREE)).toBe(a);
    let disposed = false;
    a.addEventListener('dispose', () => {
      disposed = true;
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ alphaMap: a }));
    disposeObject(mesh);
    expect(disposed).toBe(false);
    clearTextureCaches();
    expect(disposed).toBe(true);
  });
});

describe('room corners in the shell (#754)', () => {
  const room = (over: Partial<RoomBuilderOptions> = {}): ThreeNS.Scene => {
    const scene = new THREE.Scene();
    buildRoom(THREE, {
      scene, width: 8, depth: 6, floorColor: '#ccc',
      wallOpenings: computeWallOpenings([makeItem({ id: 'd', type: 'door', width: 0.9, depth: 0.12, height: 2.05, position: { x: -2, z: -3 } })], 8, 6, 3),
      floorPlanImage: null, floorPlanOpacity: 1, floorPlanFitMode: 'stretch', floorPlan3DEffect: false,
      ...over,
    });
    return scene;
  };
  const corners = (scene: ThreeNS.Scene) => scene.children.filter((o) => o.name.startsWith('Corner ')) as ThreeNS.Mesh[];

  it('puts a foot strip and a head strip on each wall, tagged like it, casting nothing, never hit', () => {
    const scene = room({ roomCorners: { head: true } });
    const strips = corners(scene);
    expect(strips).toHaveLength(8);
    for (const strip of strips) {
      expect(strip.userData).toMatchObject({ type: 'wall' });
      expect(['north', 'south', 'east', 'west']).toContain(strip.userData.wallId);
      expect(strip.castShadow).toBe(false);
      const hits: THREE.Intersection[] = [];
      strip.raycast(new THREE.Raycaster(), hits);
      expect(hits).toHaveLength(0);
      const material = strip.material as ThreeNS.MeshBasicMaterial;
      expect(material.depthWrite).toBe(false);
      expect(material.alphaMap).toBe(cornerGradient(THREE));
    }
    expect(strips.filter(isHeadStrip)).toHaveLength(4);
    disposeObject(scene);
  });

  it('builds none without the option (the GLB), on a ghosted storey, or on the Low tier', () => {
    expect(corners(room())).toHaveLength(0);
    expect(corners(room({ roomCorners: { head: true }, ghostOpacity: 0.3 }))).toHaveLength(0);
    setLowShellDetail(true);
    expect(corners(room({ roomCorners: { head: true } }))).toHaveLength(0);
  });

  it('builds no head strip where nothing closes the room above', () => {
    expect(corners(room({ roomCorners: { head: false } })).filter(isHeadStrip)).toHaveLength(0);
  });

  it('shows the head strips only while they are allowed (walking), and hides every strip with its wall', () => {
    const scene = room({ roomCorners: { head: true } });
    const strips = corners(scene);
    const heads = strips.filter(isHeadStrip);
    applyWallDisplay(scene, 0, 20, 'up', 8, 6);
    expect(heads.every((s) => !s.visible)).toBe(true);
    expect(strips.filter((s) => !isHeadStrip(s)).every((s) => s.visible)).toBe(true);
    expect(setHeadStripsShown(true)).toBe(true);
    expect(setHeadStripsShown(true)).toBe(false);
    applyWallDisplay(scene, 0, 20, 'up', 8, 6);
    expect(heads.every((s) => s.visible)).toBe(true);
    // Cutaway from the south hides the south wall's strips with it.
    applyWallDisplay(scene, 0, 20, 'cutaway', 8, 6);
    expect(strips.filter((s) => s.userData.wallId === 'south').every((s) => !s.visible)).toBe(true);
    expect(strips.filter((s) => s.userData.wallId === 'north').every((s) => s.visible)).toBe(true);
    applyWallDisplay(scene, 0, 20, 'down', 8, 6);
    expect(strips.every((s) => !s.visible)).toBe(true);
    disposeObject(scene);
  });

  it('leaves the GLB without them', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [] })] });
    const root = buildExportBuilding(THREE, layout);
    const names: string[] = [];
    root.traverse((node) => names.push(node.name));
    expect(names.some((name) => name.startsWith('Corner '))).toBe(false);
    disposeObject(root);
  });
});
