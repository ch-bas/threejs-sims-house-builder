/**
 * The electrical fittings (#1112): sockets and switches on a wall, light
 * points on the ceiling. Only the type names and the heights they hang at,
 * with no imports, so the low modules (mount bands, collision, wall
 * snapping) can ask without importing the layer's logic (lib/electrical.ts).
 */

/** A single socket outlet. */
export const SOCKET_TYPE = 'socket';
/** A double socket outlet. */
export const DOUBLE_SOCKET_TYPE = 'double-socket';
/** A light switch; it may control lamps (`FurnitureItem.controlsLamps`). */
export const LIGHT_SWITCH_TYPE = 'light-switch';
/** A ceiling light point: a flush fitting that lights like a lamp. */
export const CEILING_LIGHT_TYPE = 'ceiling-light';

const WALL_FITTINGS: ReadonlySet<string> = new Set([SOCKET_TYPE, DOUBLE_SOCKET_TYPE, LIGHT_SWITCH_TYPE]);
const FITTINGS: ReadonlySet<string> = new Set([...WALL_FITTINGS, CEILING_LIGHT_TYPE]);

/** Whether a type is one of the electrical fittings. */
export function isElectricalFitting(type: string): boolean {
  return FITTINGS.has(type);
}

/** Whether a type is a fitting set flush in a wall: a socket or a switch. */
export function isWallFitting(type: string): boolean {
  return WALL_FITTINGS.has(type);
}

/** Whether a type is a light switch. */
export function isLightSwitch(type: string): boolean {
  return type === LIGHT_SWITCH_TYPE;
}

/**
 * Where a wall fitting's plate starts above its floor, metres: sockets low on
 * the wall, the switch beside a door at hand height. One generic set, not any
 * country's regulations.
 */
export const SOCKET_MOUNT_Y = 0.25;
export const SWITCH_MOUNT_Y = 1.0;
