import { BASEBOARD_HEIGHT } from './baseboard';
import { markSharedTexture } from './builder-utils';
import { REVEAL_BOARD } from './reveals';
import { DisposableLruCache } from './texture-lru';
import type { FloorOpening, WallOpening } from './wall-openings';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * Room corners (#754): a soft dark strip on the room side of each outer wall,
 * along its foot (over the skirting) and its head (under the ceiling), the
 * occlusion a real room has where two surfaces meet. Baked like the floor's
 * contact map, so it costs a textured quad per strip and no shader work:
 * every wall's strips are one mesh, and every strip shares one small
 * gradient texture. The head strips show only while walking, where a
 * ceiling is drawn over the room; from orbit there is none, and a dark band
 * under the wall tops would read as dirt.
 */

/** The foot strip: from the skirting's top up this far, darkest at the skirting. */
export const CORNER_FOOT_HEIGHT = 0.3;
/** The head strip: from the ceiling down this far, darkest at the ceiling. */
export const CORNER_HEAD_HEIGHT = 0.32;
/** How dark each strip is at its dark edge (black, by alpha). */
export const CORNER_FOOT_ALPHA = 0.2;
export const CORNER_HEAD_ALPHA = 0.16;
/**
 * Off the wall's inside face: under the skirting's 3 mm, so the board still
 * covers the strip's foot, and far enough not to z-fight the face (#276); a
 * polygon offset settles what depth precision leaves.
 */
export const CORNER_WALL_GAP = 0.002;

/** One strip in a wall's own frame: x along it, y up from its centre. `dark` is the edge it fades from. */
export interface CornerStrip {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  dark: 'bottom' | 'top';
}

/** [from, to] runs of `[low, high]` that miss every span in `cuts`. */
export function runsBetween(low: number, high: number, cuts: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const sorted = [...cuts].filter(([a, b]) => b > low && a < high).sort((p, q) => p[0] - q[0]);
  const runs: Array<[number, number]> = [];
  let at = low;
  for (const [a, b] of sorted) {
    if (a > at) runs.push([at, a]);
    at = Math.max(at, b);
  }
  if (high > at) runs.push([at, high]);
  return runs.filter(([a, b]) => b - a > 1e-3);
}

/**
 * The strips of one wall, broken at every opening whose hole (and lining)
 * reaches into their band. `head` adds the strips under the ceiling. Pure.
 */
export function cornerStrips(
  openings: readonly WallOpening[],
  wallWidth: number,
  wallHeight: number,
  { head, lined, headCuts = [] }: { head: boolean; lined: boolean; headCuts?: ReadonlyArray<readonly [number, number]> }
): CornerStrip[] {
  const halfW = wallWidth / 2;
  const halfH = wallHeight / 2;
  // Lined openings reach a board further into the wall each side and above.
  const board = (o: WallOpening): number => (lined && o.id !== 'entrance' && !o.unlined ? REVEAL_BOARD : 0);
  const cutsIn = (bottom: number, top: number): Array<[number, number]> =>
    openings
      .filter((o) => o.bottomFromFloor - board(o) < top && o.bottomFromFloor + o.height + board(o) > bottom)
      .map((o) => [o.centerAlongWall - o.width / 2 - board(o), o.centerAlongWall + o.width / 2 + board(o)]);
  const strips: CornerStrip[] = [];
  const footBottom = Math.min(BASEBOARD_HEIGHT, wallHeight);
  const footTop = Math.min(footBottom + CORNER_FOOT_HEIGHT, wallHeight);
  for (const [x0, x1] of runsBetween(-halfW, halfW, cutsIn(footBottom, footTop))) {
    strips.push({ x0, x1, y0: -halfH + footBottom, y1: -halfH + footTop, dark: 'bottom' });
  }
  if (head) {
    // Never down into the foot strip on a low storey.
    const headBottom = Math.max(footTop, wallHeight - CORNER_HEAD_HEIGHT);
    for (const [x0, x1] of runsBetween(-halfW, halfW, [...cutsIn(headBottom, wallHeight), ...headCuts])) {
      if (wallHeight - headBottom > 1e-3) strips.push({ x0, x1, y0: -halfH + headBottom, y1: halfH, dark: 'top' });
    }
  }
  return strips;
}

/** How close to a wall a hole in the ceiling must come to leave no ceiling along it. */
export const CEILING_GAP_REACH = 0.3;

/**
 * Where no ceiling meets a wall (#754): the spans, in the wall's own x, of
 * every hole in the floor above (a stairwell) that comes within
 * `CEILING_GAP_REACH` of the wall's room face. The wall's frame is its
 * centre `origin` (world x, z) and its turn `rotateY`, local +z into the
 * room. Each hole counts by its turned rectangle's corners. Pure.
 */
export function headGaps(
  holes: readonly Pick<FloorOpening, 'centerX' | 'centerZ' | 'width' | 'depth' | 'rotation'>[],
  origin: readonly [number, number],
  rotateY: number
): Array<[number, number]> {
  const ax = Math.cos(rotateY);
  const az = -Math.sin(rotateY);
  const nx = Math.sin(rotateY);
  const nz = Math.cos(rotateY);
  const gaps: Array<[number, number]> = [];
  for (const hole of holes) {
    const cos = Math.cos(hole.rotation);
    const sin = Math.sin(hole.rotation);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
      const dx = (sx! * hole.width) / 2;
      const dz = (sz! * hole.depth) / 2;
      const x = hole.centerX + dx * cos + dz * sin - origin[0];
      const z = hole.centerZ - dx * sin + dz * cos - origin[1];
      return { along: x * ax + z * az, off: x * nx + z * nz };
    });
    const nearest = Math.min(...corners.map((c) => c.off));
    const farthest = Math.max(...corners.map((c) => c.off));
    if (nearest > CEILING_GAP_REACH || farthest < -1e-6) continue;
    gaps.push([Math.min(...corners.map((c) => c.along)), Math.max(...corners.map((c) => c.along))]);
  }
  return gaps;
}

/** The strips as one indexed geometry, facing +z at `CORNER_WALL_GAP`; v is 0 at each strip's dark edge. */
export function buildCornerGeometry(THREE: ThreeModule, strips: readonly CornerStrip[]): ThreeNS.BufferGeometry | null {
  if (strips.length === 0) return null;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const { x0, x1, y0, y1, dark } of strips) {
    const first = positions.length / 3;
    const [vBottom, vTop] = dark === 'bottom' ? [0, 1] : [1, 0];
    positions.push(x0, y0, CORNER_WALL_GAP, x1, y0, CORNER_WALL_GAP, x1, y1, CORNER_WALL_GAP, x0, y1, CORNER_WALL_GAP);
    uvs.push(0, vBottom, 1, vBottom, 1, vTop, 0, vTop);
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

const GRADIENT_TEXELS = 64;

/** Alpha down a strip, 1 at its dark edge (v = 0) to 0, eased so the fade has no line. */
export function cornerFade(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return (1 - t) ** 2.2;
}

/** The one gradient every strip shares; the texture caches free it at unmount. */
const gradientCache = new DisposableLruCache<ThreeNS.Texture>(1);

export function cornerGradient(THREE: ThreeModule): ThreeNS.Texture {
  const cached = gradientCache.get('corner');
  if (cached) return cached;
  const data = new Uint8Array(GRADIENT_TEXELS * 4);
  for (let row = 0; row < GRADIENT_TEXELS; row++) {
    // alphaMap reads green; every channel carries it.
    data.fill(Math.round(255 * cornerFade((row + 0.5) / GRADIENT_TEXELS)), row * 4, row * 4 + 4);
  }
  const texture = markSharedTexture(new THREE.DataTexture(data, 1, GRADIENT_TEXELS));
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  gradientCache.set('corner', texture);
  return texture;
}

/** A strip mesh's material: black by alpha, no depth write, pulled a hair towards the camera. */
export function cornerMaterial(THREE: ThreeModule, opacity: number): ThreeNS.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: 0x000000,
    alphaMap: cornerGradient(THREE),
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/** Head strips, shown only while a ceiling is drawn (walking). A WeakSet: the GLB writes userData. */
const headStrips = new WeakSet<ThreeNS.Object3D>();
let headStripsShown = false;

export function markHeadStrips(mesh: ThreeNS.Object3D): void {
  headStrips.add(mesh);
}

export function isHeadStrip(obj: ThreeNS.Object3D): boolean {
  return headStrips.has(obj);
}

/** Whether head strips may show now; applyWallDisplay reads it. */
export function headStripsAllowed(): boolean {
  return headStripsShown;
}

/** Show or hide the head strips from now on (walkthrough). True when it changed; the caller re-applies the wall display. */
export function setHeadStripsShown(shown: boolean): boolean {
  if (shown === headStripsShown) return false;
  headStripsShown = shown;
  return true;
}
