import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { roofSlope, roofSlopeSides } from '../lib/dormers';
import { L_ROOF_MITRE_GAP, lRoofFaces, mitreReach } from '../lib/l-roof';
import { ROOF_EAVE_OVERHANG, lRoofWings, roofPeakHeight } from '../lib/roof-shape';
import {
  ATTIC_CEILING_GAP,
  ATTIC_TAG,
  ROOF_OFF_STOREY_KEY,
  buildAtticCeiling,
  buildRoof,
  removeAtticCeiling,
  roofSurfaceUvs,
  setRoofOnStorey,
  setRoofShellHidden,
} from './roof';
import type { RoofSpec, RoofStyle } from '../lib/types';

function roofMeshes(style: RoofStyle, width: number, depth: number): THREE.Mesh[] {
  const scene = new THREE.Scene();
  buildRoof(THREE, { scene, width, depth, baseY: 3, spec: { style } });
  const meshes: THREE.Mesh[] = [];
  scene.traverse((obj) => {
    // The fascia boards are untextured trim; only the shingled surface counts.
    if (obj instanceof THREE.Mesh && !(obj.geometry instanceof THREE.BoxGeometry && style !== 'flat')) meshes.push(obj);
  });
  return meshes;
}

/** Every triangle's UV edge lengths equal its 3D edge lengths: UVs are metres, undistorted. */
function expectMetreUvs(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  expect(geometry.index).toBeNull();
  expect(uv.count).toBe(pos.count);
  for (let t = 0; t < pos.count; t += 3) {
    for (const [a, b] of [[t, t + 1], [t + 1, t + 2], [t, t + 2]] as const) {
      const d3 = Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b));
      const d2 = Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b));
      expect(d2).toBeCloseTo(d3, 5);
    }
  }
}

describe('roofSurfaceUvs (#211)', () => {
  it('runs u along the eave and v up the slope, in metres', () => {
    // A south-facing slope: eave along x at z = 2, ridge at y = 1, z = 0.
    const uvs = roofSurfaceUvs([-3, 0, 2, 3, 0, 2, 0, 1, 0]);
    expect(uvs[2]! - uvs[0]!).toBeCloseTo(6); // eave length along u
    expect(uvs[3]!).toBeCloseTo(uvs[1]!); // eave is one shingle row
    expect(uvs[5]! - uvs[1]!).toBeCloseTo(Math.hypot(1, 2)); // slope length along v, upward
  });

  it('keeps v pointing up the slope whatever the winding', () => {
    const uvs = roofSurfaceUvs([3, 0, 2, -3, 0, 2, 0, 1, 0]);
    expect(uvs[5]! - uvs[1]!).toBeCloseTo(Math.hypot(1, 2));
  });
});

describe('buildRoof surface UVs (#211)', () => {
  it.each(['flat', 'gable', 'hipped'] as const)('%s roof carries undistorted metre-space UVs', (style) => {
    const meshes = roofMeshes(style, 8, 6);
    expect(meshes).toHaveLength(1);
    expectMetreUvs(meshes[0]!.geometry);
  });

  it('gives every hipped slope its own planar UVs, not one constant texel', () => {
    const uv = roofMeshes('hipped', 8, 6)[0]!.geometry.getAttribute('uv');
    const vs = new Set<number>();
    for (let i = 0; i < uv.count; i++) vs.add(Math.round(uv.getY(i) * 1000));
    expect(vs.size).toBeGreaterThan(1);
  });

  it('keeps the shingle density independent of the roof size', () => {
    // Texture repeat is a per-metre constant; with metre UVs the span of v on
    // a bigger roof grows with its slope length, not quadratically.
    const vSpan = (w: number, d: number): number => {
      const uv = roofMeshes('gable', w, d)[0]!.geometry.getAttribute('uv');
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < uv.count; i++) {
        min = Math.min(min, uv.getY(i));
        max = Math.max(max, uv.getY(i));
      }
      return max - min;
    };
    expect(vSpan(16, 12) / vSpan(8, 6)).toBeLessThanOrEqual(2 + 1e-6);
  });
});

describe('the slope dormers fit to is the slope built (#916)', () => {
  const roofs: RoofSpec[] = [];
  for (const style of ['gable', 'hipped'] as const) {
    for (const pitch of [undefined, 0.6, 1.5]) {
      for (const ridge of [undefined, 'x', 'z'] as const) {
        roofs.push({ style, ...(pitch === undefined ? {} : { pitch }), ...(ridge ? { ridge } : {}) });
      }
    }
  }
  const sizes: [number, number][] = [[10, 8], [6, 9], [5, 12], [3, 3]];
  const cases = roofs.flatMap((roof) => sizes.map(([w, d]) => [JSON.stringify(roof), w, d, roof] as const));

  it.each(cases)('%s on %d × %d', (_name, width, depth, roof) => {
    const scene = new THREE.Scene();
    const baseY = 3;
    buildRoof(THREE, { scene, width, depth, baseY, spec: roof });
    let body: THREE.Mesh | undefined;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'Roof') body = obj;
    });
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body!);
    const sides = roofSlopeSides(roof, width, depth);
    expect(sides.length).toBe(roof.style === 'hipped' ? 4 : 2);
    for (const side of sides) {
      const slope = roofSlope(roof, width, depth, side)!;
      expect(box.max.y - baseY).toBeCloseTo(slope.peak, 5);
      // The eaves the slope runs down to are where the built roof ends.
      const across = side === 'north' || side === 'south' ? box.max.z - box.min.z : box.max.x - box.min.x;
      expect(across / 2).toBeCloseTo(slope.halfRun, 5);
    }
    if (roof.style !== 'gable') return;
    // The ridge: the top vertices run along the axis the dormer slopes don't face.
    const position = body!.geometry.getAttribute('position');
    const top = new THREE.Box3();
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(body!.matrixWorld);
      if (point.y > box.max.y - 1e-4) top.expandByPoint(point);
    }
    const alongX = top.max.x - top.min.x > top.max.z - top.min.z;
    expect(alongX).toBe(sides.includes('north'));
  });
});

describe('setRoofOnStorey (#283)', () => {
  it('flags every top-level roof object and nothing else', () => {
    const scene = new THREE.Scene();
    buildRoof(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'gable', dormers: [{ id: 'd', side: 'north', width: 1.6, window: true }] } });
    const other = new THREE.Object3D();
    other.userData.type = 'wall';
    scene.add(other);
    const roofs = scene.children.filter((obj) => obj.userData.type === 'roof');
    expect(roofs.length).toBeGreaterThan(1);

    setRoofOnStorey(scene, false);
    expect(roofs.every((obj) => obj.userData[ROOF_OFF_STOREY_KEY] === true)).toBe(true);
    expect(other.userData[ROOF_OFF_STOREY_KEY]).toBeUndefined();
    setRoofOnStorey(scene, true);
    expect(roofs.every((obj) => obj.userData[ROOF_OFF_STOREY_KEY] === false)).toBe(true);
  });
});

describe('walkthrough attic ceiling (#487)', () => {
  const DORMER = { id: 'd', side: 'north' as const, width: 2, window: true };
  const atticOf = (scene: THREE.Scene) => scene.children.filter((obj) => obj.userData.type === ATTIC_TAG);
  const shell = (scene: THREE.Scene): { colorWrite: boolean; depthWrite: boolean } => {
    const found: THREE.Material[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'Roof') found.push(...(Array.isArray(obj.material) ? obj.material : [obj.material]));
    });
    expect(found.length).toBeGreaterThan(0);
    return { colorWrite: found.every((m) => m.colorWrite), depthWrite: found.every((m) => m.depthWrite) };
  };

  it.each(['flat', 'gable', 'hipped'] as const)('lays a plain plate just under a %s roof, out to the eaves', (style) => {
    const scene = new THREE.Scene();
    expect(buildAtticCeiling(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style } })).toBe(0);
    const [attic] = atticOf(scene);
    const box = new THREE.Box3().setFromObject(attic!);
    expect(box.max.y).toBeCloseTo(3 - ATTIC_CEILING_GAP, 5);
    expect(box.max.x - box.min.x).toBeCloseTo(8 + 0.7, 5);
    expect(box.max.z - box.min.z).toBeCloseTo(6 + 0.7, 5);
    attic!.traverse((obj) => {
      expect(obj.castShadow).toBe(false);
      if (obj instanceof THREE.Mesh) expect((obj.material as THREE.MeshStandardMaterial).map).toBeNull();
    });
  });

  it('builds nothing without a roof, and replaces itself on a rebuild', () => {
    const scene = new THREE.Scene();
    expect(buildAtticCeiling(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'none' } })).toBeNull();
    expect(scene.children).toHaveLength(0);
    buildAtticCeiling(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'gable' } });
    buildAtticCeiling(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'gable', dormers: [DORMER] } });
    expect(atticOf(scene)).toHaveLength(1);
    removeAtticCeiling(scene);
    expect(scene.children).toHaveLength(0);
  });

  it('opens a well per dormer, rising past the roof base to the dormer', () => {
    const scene = new THREE.Scene();
    expect(buildAtticCeiling(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'gable', dormers: [DORMER] } })).toBe(1);
    const box = new THREE.Box3().setFromObject(atticOf(scene)[0]!);
    expect(box.max.y).toBeGreaterThan(3.5);
  });

  it('hides the shingled body from the colour pass only, and brings it back', () => {
    const scene = new THREE.Scene();
    buildRoof(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'gable', dormers: [DORMER] } });
    const others: THREE.Material[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name !== 'Roof') others.push(...(Array.isArray(obj.material) ? obj.material : [obj.material]));
    });
    setRoofShellHidden(scene, true);
    expect(shell(scene).colorWrite).toBe(false);
    expect(shell(scene).depthWrite).toBe(false);
    // The fascia and the dormers stay; so do visibility (the wall-display modes') and the shadow.
    expect(others.every((m) => m.colorWrite && m.depthWrite)).toBe(true);
    scene.traverse((obj) => expect(obj.visible).toBe(true));
    setRoofShellHidden(scene, false);
    expect(shell(scene).colorWrite).toBe(true);
    expect(shell(scene).depthWrite).toBe(true);
  });

  it('keeps the shell mark out of userData, which the GLB export writes out', () => {
    const scene = new THREE.Scene();
    buildRoof(THREE, { scene, width: 8, depth: 6, baseY: 3, spec: { style: 'hipped' } });
    scene.traverse((obj) => expect(Object.keys(obj.userData).every((key) => key === 'type')).toBe(true));
  });
});

describe('the roof over an L (#785)', () => {
  const cutout = { corner: 'ne' as const, width: 4, depth: 3 };
  const build = (spec: RoofSpec, gableWalls?: Parameters<typeof buildRoof>[1]['gableWalls']) => {
    const scene = new THREE.Scene();
    buildRoof(THREE, { scene, width: 10, depth: 8, baseY: 3, spec, cutout, ...(gableWalls ? { gableWalls } : {}) });
    return scene;
  };
  const bodyOf = (scene: THREE.Scene): THREE.Mesh => {
    const found: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'Roof') found.push(obj);
    });
    expect(found).toHaveLength(1);
    return found[0]!;
  };

  it.each(['gable', 'hipped'] as const)('builds a %s roof over the L, out to the eaves and up to its peak', (style) => {
    const scene = build({ style });
    const body = bodyOf(scene);
    expectMetreUvs(body.geometry);
    const box = new THREE.Box3().setFromObject(body);
    expect(box.min.x).toBeCloseTo(-5.35, 5);
    expect(box.max.x).toBeCloseTo(5.35, 5);
    expect(box.min.z).toBeCloseTo(-4.35, 5);
    expect(box.max.z).toBeCloseTo(4.35, 5);
    expect(box.min.y).toBeCloseTo(3, 5);
    expect(box.max.y).toBeCloseTo(3 + roofPeakHeight(style, 10, 8, cutout), 5);
    // Nothing stands over the cut corner: a ray down through it meets no roof.
    const ray = new THREE.Raycaster(new THREE.Vector3(4, 10, -3.2), new THREE.Vector3(0, -1, 0));
    expect(ray.intersectObject(body).length).toBe(0);
    // In the valley the ray meets the slope it should, once on the way down.
    const down = new THREE.Raycaster(new THREE.Vector3(0.6, 10, -0.2), new THREE.Vector3(0, -1, 0));
    const hits = down.intersectObject(body).map((hit) => hit.point.y);
    expect(hits[0]).toBeCloseTo(3 + topAt(style, 0.6, -0.2), 5);
  });

  it('wears each gable end in its wall’s finish, one draw per finish', () => {
    const one = bodyOf(build({ style: 'gable' })).material as THREE.Material[];
    // Shingles, soffit, bargeboard and the ends in one finish.
    expect(one).toHaveLength(4);
    const scene = build({ style: 'gable' }, { colors: { north: '#112233', south: '#445566', east: '#112233' } });
    const materials = bodyOf(scene).material as THREE.MeshStandardMaterial[];
    expect(materials).toHaveLength(5);
    expect(materials.slice(3).map((m) => `#${m.color.getHexString()}`).sort()).toEqual(['#112233', '#445566']);
  });

  it('builds a terrace L’s gable with the main ridge along x (#785)', () => {
    const peakOf = (terrace: boolean) => {
      const scene = new THREE.Scene();
      buildRoof(THREE, { scene, width: 12, depth: 6, baseY: 3, spec: { style: 'gable' }, cutout: { corner: 'ne', width: 2, depth: 2 }, terrace });
      return new THREE.Box3().setFromObject(bodyOf(scene)).max.y - 3;
    };
    const cut = { corner: 'ne' as const, width: 2, depth: 2 };
    expect(peakOf(false)).toBeCloseTo(roofPeakHeight('gable', 12, 6, cut), 6);
    expect(peakOf(true)).toBeCloseTo(roofPeakHeight({ style: 'gable', ridge: 'x' }, 12, 6, cut), 6);
    expect(peakOf(true)).not.toBeCloseTo(peakOf(false), 3);
  });

  it('builds no dormer on an L, and its attic opens no well', () => {
    const spec: RoofSpec = { style: 'gable', dormers: [{ id: 'd', side: 'south', width: 2, window: true }] };
    const scene = build(spec);
    const dormers: THREE.Object3D[] = [];
    scene.traverse((obj) => {
      if (obj.userData.dormerId !== undefined) dormers.push(obj);
    });
    expect(dormers).toHaveLength(0);
    expect(buildAtticCeiling(THREE, { scene, width: 10, depth: 8, baseY: 3, spec, cutout })).toBe(0);
  });

  it('hides its shingled body for the walkthrough attic like any roof', () => {
    const scene = build({ style: 'hipped' });
    setRoofShellHidden(scene, true);
    const materials = bodyOf(scene).material as THREE.Material[];
    expect(materials.every((m) => !m.colorWrite && !m.depthWrite)).toBe(true);
    setRoofShellHidden(scene, false);
    expect(materials.every((m) => m.colorWrite && m.depthWrite)).toBe(true);
  });

  it('runs fascia boards along the eaves, every board tagged with the roof', () => {
    const scene = build({ style: 'hipped' });
    const boards: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'Fascia') boards.push(obj);
    });
    expect(boards).toHaveLength(6);
    for (const board of boards) expect(board.userData.type).toBe('roof');
  });

  it('mitres the side wing’s eave board to the main verge it meets (#1143)', () => {
    const scene = build({ style: 'gable' });
    scene.updateMatrixWorld(true);
    const [main] = lRoofWings('gable', { width: 10, height: 8, cutout })!;
    const eave = main!.ridgeAt + main!.halfSpan;
    const gable = main!.along[1] + ROOF_EAVE_OVERHANG;
    const boards: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === 'Fascia') boards.push(obj);
    });
    const board = boards.find((b) => Math.abs(new THREE.Box3().setFromObject(b).getCenter(new THREE.Vector3()).z - gable) < 1e-6);
    expect(board).toBeDefined();
    const points: THREE.Vector3[] = [];
    const positions = board!.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(board!.matrixWorld));
    // Its end at the verge's foot: the top edge reaches up the verge to just under its top, the bottom stops short.
    const top = Math.max(...points.map((p) => p.y));
    const bottom = Math.min(...points.map((p) => p.y));
    const reachAt = (y: number) => Math.min(...points.filter((p) => Math.abs(p.y - y) < 1e-9).map((p) => p.x));
    expect(reachAt(top)).toBeCloseTo(eave - mitreReach(top - 3, main!.slope), 5);
    expect(reachAt(bottom)).toBeCloseTo(eave - mitreReach(bottom - 3, main!.slope), 5);
    expect(main!.slope * (eave - reachAt(top)) - (top - 3)).toBeCloseTo(L_ROOF_MITRE_GAP, 5);
  });
});

/** The L roof's top straight above a plan point, from lib/l-roof's faces. */
function topAt(style: 'gable' | 'hipped', x: number, z: number): number {
  const faces = lRoofFaces(style, { width: 10, height: 8, cutout: { corner: 'ne', width: 4, depth: 3 } })!;
  let top = -Infinity;
  for (const face of faces) {
    if (face.normal.y <= 1e-6) continue;
    const inside = face.points.every((a, i) => {
      const c = face.points[(i + 1) % face.points.length]!;
      return (c.x - a.x) * (z - a.z) - (c.z - a.z) * (x - a.x) <= 1e-12;
    });
    if (!inside) continue;
    const p = face.points[0]!;
    top = Math.max(top, p.y - (face.normal.x * (x - p.x) + face.normal.z * (z - p.z)) / face.normal.y);
  }
  return top;
}
