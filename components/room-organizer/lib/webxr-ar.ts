import type { FurnitureItem, RoomLayout } from './types';

/**
 * AR on Android (#1119): a WebXR `immersive-ar` session with a hit test, the
 * counterpart of the iOS Quick Look path (lib/ar-view.ts, #937). This module
 * is the pure part: the support probe, the session's features, the two
 * scales and the placement maths. The session itself lives in
 * three/webxr-session.ts and loads on the button press.
 */

/** What the session shows: the house on a table, or one item life-size on the floor. */
export type ArMode = 'house' | 'item';

/** The house at table size, like the USDZ (#937): a 10 m house is 20 cm. */
export const AR_TABLE_SCALE = 1 / 50;

/** The model's scale in a mode: the house at 1:50, an item at 1:1. */
export function arModeScale(mode: ArMode): number {
  return mode === 'house' ? AR_TABLE_SCALE : 1;
}

/**
 * Which way the model's front looks in its own frame: +1 for +z, −1 for −z.
 * The house's street side is the north wall, at −z; an item's front is +z
 * (the builders' convention).
 */
export function arModeFront(mode: ArMode): 1 | -1 {
  return mode === 'house' ? -1 : 1;
}

/** How long the probe waits for the browser before it says no. */
export const AR_PROBE_TIMEOUT_MS = 4000;

/**
 * Whether this browser can start an `immersive-ar` session (Chrome on an
 * ARCore phone). Never throws and never hangs: no `navigator.xr`, a refusal
 * or a probe that doesn't answer in time all mean no, and the button stays
 * hidden.
 */
export async function immersiveArSupported(
  xr: Pick<XRSystem, 'isSessionSupported'> | undefined = globalThis.navigator?.xr,
  timeoutMs = AR_PROBE_TIMEOUT_MS
): Promise<boolean> {
  if (!xr || typeof xr.isSessionSupported !== 'function') return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    return (await Promise.race([xr.isSessionSupported('immersive-ar'), timeout])) === true;
  } catch {
    return false;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * The session's features: the hit test is required (no placement without
 * it); the DOM overlay, for the hint and the Turn and Close buttons, is
 * optional, so a phone without it still places (Close is then the system
 * back).
 */
export function arSessionInit(overlay: Element | null): XRSessionInit {
  return overlay
    ? { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: overlay } }
    : { requiredFeatures: ['hit-test'] };
}

/** A point in the session's reference space. */
export interface ArPoint {
  x: number;
  y: number;
  z: number;
}

/** A pose matrix as WebXR hands it over: 16 numbers, column-major. */
export type PoseMatrix = ArrayLike<number>;

/** The position a pose matrix carries (its translation column). */
export function posePosition(matrix: PoseMatrix): ArPoint {
  return { x: matrix[12] ?? 0, y: matrix[13] ?? 0, z: matrix[14] ?? 0 };
}

/** How far from level a surface may tilt and still take the model. */
export const AR_MAX_TILT_RAD = (25 * Math.PI) / 180;

/**
 * Whether a hit pose is on a surface facing up (a floor or a table top):
 * the hit test's pose has the surface normal as its y axis. A wall or a
 * ceiling doesn't take the house or a sofa.
 */
export function isUpwardSurface(matrix: PoseMatrix, maxTilt = AR_MAX_TILT_RAD): boolean {
  const x = matrix[4] ?? 0;
  const y = matrix[5] ?? 0;
  const z = matrix[6] ?? 0;
  const length = Math.hypot(x, y, z);
  if (!(length > 0)) return false;
  return y / length >= Math.cos(maxTilt);
}

/**
 * The turn about the vertical that points a model's front at the viewer
 * from `at`: the front axis (±z) rotated by the angle meets the direction to
 * the viewer on the ground. A viewer straight above keeps the model unturned.
 * In [0, 2π), like the editor's rotations.
 */
export function yawFacingViewer(at: ArPoint, viewer: ArPoint, front: 1 | -1): number {
  const dx = (viewer.x - at.x) * front;
  const dz = (viewer.z - at.z) * front;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return normaliseAngle(Math.atan2(dx, dz));
}

/** An angle in [0, 2π). */
export function normaliseAngle(angle: number): number {
  const turn = Math.PI * 2;
  const wrapped = angle % turn;
  const result = wrapped < 0 ? wrapped + turn : wrapped;
  return result >= turn ? 0 : result;
}

/** One press of Turn: an eighth of a turn. */
export const AR_TURN_STEP = Math.PI / 4;

/** Where the model stands once placed. */
export interface ArPlacement extends ArPoint {
  yaw: number;
}

/**
 * Where a tap puts the model: on the surface the reticle shows, turned to
 * face the viewer, plus the turns the player asked for. Null when the
 * reticle has no surface (the tap places nothing).
 */
export function placeAt(hit: PoseMatrix | null, viewer: ArPoint, mode: ArMode, turns = 0): ArPlacement | null {
  if (!hit || !isUpwardSurface(hit)) return null;
  const at = posePosition(hit);
  return { ...at, yaw: normaliseAngle(yawFacingViewer(at, viewer, arModeFront(mode)) + turns * AR_TURN_STEP) };
}

/** The item a 1:1 session shows, with the storey it stands on. */
export interface ArItemPick {
  item: FurnitureItem;
  floorIndex: number;
}

/**
 * The one item "This item in AR" shows: exactly one placed item selected on
 * the active storey. A multi-selection or nothing selected offers no item.
 */
export function arItemFor(
  layout: Pick<RoomLayout, 'floors'>,
  activeFloorIndex: number,
  selectedIds: ReadonlySet<string>
): ArItemPick | null {
  if (selectedIds.size !== 1) return null;
  const floor = layout.floors[activeFloorIndex];
  if (!floor) return null;
  const [id] = selectedIds;
  const item = floor.items.find((candidate) => candidate.id === id);
  if (!item || !item.position) return null;
  return { item, floorIndex: activeFloorIndex };
}
