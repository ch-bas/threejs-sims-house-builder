import { BALCONY_RAIL_HEIGHT, BALCONY_SLAB, COVER_POST, balconyRails, coverFrame, coveredGrounds, shownBalconies, type BalconySite, type RailRun, type ShownBalcony } from '../lib/extensions';
import { mergeParts } from './builder-utils';
import { shutOutIndoorLampsUnder } from './outdoor-lamps';
import type { LaidGround } from '../lib/grounds';
import type { TerrainSpec } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * Exterior extensions in 3D (#1117): a pergola or a carport over a garden
 * surface, and an upper storey's balconies. The scene (the lot's scenery and
 * the shell effect) and the GLB build them with these, so the file is the
 * view. Each structure is a handful of boxes merged per material.
 */

/** A beam's depth and width under the top (m). */
const BEAM_DEPTH = 0.18;
const BEAM_WIDTH = 0.08;
/** A pergola's rafters: their size and spacing (m). */
const RAFTER_DEPTH = 0.12;
const RAFTER_WIDTH = 0.05;
const RAFTER_SPACING = 0.4;
/** A carport's roof sheet (m). */
const ROOF_DEPTH = 0.06;
/** A post's foot reaches this far into the surface under it, so no seam shows at its base (m). */
const POST_SINK = 0.04;
/** A balcony's slab stands this far off the wall's face (#276): no coplanar faces. */
export const BALCONY_WALL_GAP = 0.01;
const RAIL_BAR = 0.04;
const BALUSTER = 0.02;
const BALUSTER_SPACING = 0.12;

const TIMBER = 0x8a5a36;
const STEEL = 0x5d6268;
const ROOF_SHEET = 0x7d838a;
const SLAB = 0xd9d4ca;
const RAIL = 0x2f3337;

/** A box of `sx` × `sy` × `sz` centred at (x, y, z), ready to merge. */
function box(THREE: ThreeModule, sx: number, sy: number, sz: number, x: number, y: number, z: number): ThreeNS.BufferGeometry {
  const geometry = new THREE.BoxGeometry(sx, sy, sz);
  geometry.translate(x, y, z);
  return geometry;
}

/** A box along a run in plan, `width` across it, from `y0` up to `y1`. */
function runBox(THREE: ThreeModule, run: RailRun, width: number, y0: number, y1: number): ThreeNS.BufferGeometry {
  const alongX = Math.abs(run.z2 - run.z1) < 1e-9;
  const length = Math.hypot(run.x2 - run.x1, run.z2 - run.z1) + width;
  return box(THREE, alongX ? length : width, y1 - y0, alongX ? width : length, (run.x1 + run.x2) / 2, (y0 + y1) / 2, (run.z1 + run.z2) / 2);
}

function solid(THREE: ThreeModule, parts: ThreeNS.BufferGeometry[], color: number, name: string, opacity?: number): ThreeNS.Mesh {
  const material = new THREE.MeshStandardMaterial({ color, roughness: color === STEEL || color === RAIL ? 0.5 : 0.85, metalness: color === STEEL || color === RAIL ? 0.4 : 0 });
  if (opacity !== undefined) {
    material.transparent = true;
    material.opacity = opacity;
  }
  const mesh = new THREE.Mesh(mergeParts(THREE, parts), material);
  mesh.name = name;
  // A ghosted storey's parts are translucent scenery and throw no solid shadow.
  mesh.castShadow = opacity === undefined;
  mesh.receiveShadow = true;
  return mesh;
}

/** One cover: posts, beams round the top, and rafters (a pergola) or a roof sheet (a carport). */
function buildCover(THREE: ThreeModule, ground: LaidGround, terrain: TerrainSpec | undefined, halfDepth: number): ThreeNS.Group {
  const { posts, topY } = coverFrame(ground, terrain, halfDepth);
  const carport = ground.cover === 'carport';
  const group = new THREE.Group();
  group.name = carport ? 'Carport' : 'Pergola';
  const postParts = posts.map((post) => box(THREE, COVER_POST, topY - post.y + POST_SINK, COVER_POST, post.x, (topY + post.y - POST_SINK) / 2, post.z));
  const xs = posts.map((post) => post.x);
  const zs = posts.map((post) => post.z);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs);
  const beamTop = topY + BEAM_DEPTH;
  const beams = [
    { x1: x0, z1: z0, x2: x1, z2: z0 },
    { x1: x0, z1: z1, x2: x1, z2: z1 },
    { x1: x0, z1: z0, x2: x0, z2: z1 },
    { x1: x1, z1: z0, x2: x1, z2: z1 },
  ].map((run) => runBox(THREE, run, BEAM_WIDTH, topY, beamTop));
  if (carport) {
    group.add(solid(THREE, [...postParts, ...beams], STEEL, 'Frame'));
    // The sheet covers the surface, a hair inside its edge: never coplanar with a neighbour's.
    const inset = 0.005;
    group.add(solid(THREE, [box(THREE, ground.w - inset * 2, ROOF_DEPTH, ground.d - inset * 2, ground.x + ground.w / 2, beamTop + ROOF_DEPTH / 2, ground.z + ground.d / 2)], ROOF_SHEET, 'Roof'));
    return group;
  }
  // Rafters run across the shorter way, over the beams, to the surface's edge.
  const acrossX = ground.w <= ground.d;
  const rafters: ThreeNS.BufferGeometry[] = [];
  const from = acrossX ? ground.z : ground.x;
  const length = acrossX ? ground.d : ground.w;
  const count = Math.max(2, Math.round(length / RAFTER_SPACING) + 1);
  for (let i = 0; i < count; i++) {
    const along = from + RAFTER_WIDTH / 2 + ((length - RAFTER_WIDTH) * i) / (count - 1);
    const y = beamTop + RAFTER_DEPTH / 2;
    rafters.push(
      acrossX
        ? box(THREE, ground.w - 0.01, RAFTER_DEPTH, RAFTER_WIDTH, ground.x + ground.w / 2, y, along)
        : box(THREE, RAFTER_WIDTH, RAFTER_DEPTH, ground.d - 0.01, along, y, ground.z + ground.d / 2)
    );
  }
  group.add(solid(THREE, [...postParts, ...beams, ...rafters], TIMBER, 'Timber'));
  return group;
}

/** Every drawn surface's cover as one group, or null when none has one. */
export function buildCovers(THREE: ThreeModule, grounds: readonly LaidGround[], terrain: TerrainSpec | undefined, halfDepth: number): ThreeNS.Group | null {
  const covered = coveredGrounds(grounds);
  if (covered.length === 0) return null;
  const group = new THREE.Group();
  group.name = 'Covers';
  for (const ground of covered) group.add(buildCover(THREE, ground, terrain, halfDepth));
  return group;
}

/** One balcony: its slab out from the wall and a railing on its three open sides. */
export function buildBalcony(THREE: ThreeModule, shown: ShownBalcony, opacity?: number): ThreeNS.Group {
  const { rect, frame, y } = shown;
  const group = new THREE.Group();
  group.name = 'Balcony';
  // Off the wall's face by a gap; the top a hair under the storey's floor, which stops at the wall.
  const slabRect = { ...rect };
  if (frame.alongX) {
    if (frame.out < 0) slabRect.z1 -= BALCONY_WALL_GAP;
    else slabRect.z0 += BALCONY_WALL_GAP;
  } else if (frame.out < 0) slabRect.x1 -= BALCONY_WALL_GAP;
  else slabRect.x0 += BALCONY_WALL_GAP;
  const top = y - 0.002;
  group.add(
    solid(
      THREE,
      [box(THREE, slabRect.x1 - slabRect.x0, BALCONY_SLAB, slabRect.z1 - slabRect.z0, (slabRect.x0 + slabRect.x1) / 2, top - BALCONY_SLAB / 2, (slabRect.z0 + slabRect.z1) / 2)],
      SLAB,
      'Balcony slab',
      opacity
    )
  );
  // The rail stands just inside the slab's edge; its ends stop clear of the wall.
  const inset = RAIL_BAR / 2 + 0.01;
  const runs = balconyRails(
    { x0: slabRect.x0 + inset, x1: slabRect.x1 - inset, z0: slabRect.z0 + inset, z1: slabRect.z1 - inset },
    frame
  );
  const parts: ThreeNS.BufferGeometry[] = [];
  for (const run of runs) {
    parts.push(runBox(THREE, run, RAIL_BAR, top + BALCONY_RAIL_HEIGHT - RAIL_BAR, top + BALCONY_RAIL_HEIGHT));
    parts.push(runBox(THREE, run, RAIL_BAR, top + 0.08, top + 0.08 + RAIL_BAR * 0.75));
    const length = Math.hypot(run.x2 - run.x1, run.z2 - run.z1);
    const count = Math.max(2, Math.round(length / BALUSTER_SPACING) + 1);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const x = run.x1 + (run.x2 - run.x1) * t;
      const z = run.z1 + (run.z2 - run.z1) * t;
      // From just inside the slab, so its foot shares no face with the slab's top.
      parts.push(box(THREE, BALUSTER, BALCONY_RAIL_HEIGHT - RAIL_BAR + 0.01, BALUSTER, x, top - 0.005 + (BALCONY_RAIL_HEIGHT - RAIL_BAR) / 2, z));
    }
  }
  group.add(solid(THREE, parts, RAIL, 'Balcony rail', opacity));
  return group;
}

/**
 * Storey `floorIndex`'s balconies into `scene`, tagged `tag` (the shell
 * effect's floor tag, so its rebuild removes and frees them). They are
 * outdoors: the indoor lamps don't reach them.
 */
export function addBalconies(THREE: ThreeModule, scene: ThreeNS.Scene, site: BalconySite, floorIndex: number, tag: string, opacity?: number): void {
  for (const shown of shownBalconies(site, floorIndex)) {
    const group = buildBalcony(THREE, shown, opacity);
    group.userData.type = tag;
    shutOutIndoorLampsUnder(THREE, group);
    scene.add(group);
  }
}
