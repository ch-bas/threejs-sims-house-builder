/**
 * Sitting down at a table from the side and getting up again (#1203), with
 * the library's table clips: `sitDownTable` comes in from the sitter's
 * right with a quarter turn and about 0.65 m of travel, `standUpTable`
 * leaves to its left with a quarter turn back. The clips carry that travel
 * themselves (the build keeps their hips' movement), so the walker's group
 * stands still while each plays and is moved only at the cuts: from the
 * sit-down's last frame to the seated loop's first, and from the stand-up's
 * last to the idle's first. The library made those frames the same pose,
 * so a cut moves the group to where the body already is and nothing shows.
 * Pure: the clip numbers come from three/people-model `tableSitFrames`.
 */

/** A point on the floor (x, z). */
export type FloorPoint = readonly [number, number];

/**
 * What the table clips do to the hips, in the clips' own units (the body's
 * scale turns them into metres): where they are at each cut, and how far
 * the body turns across it.
 */
export interface TableSitFrames {
  /** The hips at the sit-down's end, in its frame (it starts at the idle's spot). */
  downEnd: FloorPoint;
  /** The hips at the seated loop's start. */
  seatHips: FloorPoint;
  /** The hips at the stand-up's end (it starts where the seated loop does). */
  upEnd: FloorPoint;
  /** The hips at the idle's start. */
  idleHips: FloorPoint;
  /** The body's heading at the sit-down's end less the seated loop's at its start (radians). */
  turnIn: number;
  /** The body's heading at the stand-up's end less the idle's at its start (radians). */
  turnOut: number;
}

/** Where the walker's group stands and which way it faces (Three's rotation.y). */
export interface GroupPlace {
  x: number;
  z: number;
  yaw: number;
}

/** (x, z) in a group turned to `yaw`, in the world: Three's rotation about y. */
export function turnPoint(x: number, z: number, yaw: number): [number, number] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [x * cos + z * sin, -x * sin + z * cos];
}

/**
 * The group's three places for a sit at a table: `start`, where it stands
 * and faces to play the sit-down (beside the chair, along the table), so
 * the hips land on `hips`; `seated`, where the seated loop puts the same
 * hips, facing the seat's way (`seatYaw`); and `exit`, where it stands up
 * to, facing away to the sitter's left. `scale`: the body's scale (clip
 * units to metres).
 */
export function tableSitPlaces(
  hips: { x: number; z: number },
  seatYaw: number,
  scale: number,
  frames: TableSitFrames
): { start: GroupPlace; seated: GroupPlace; exit: GroupPlace } {
  const seatedYaw = seatYaw;
  const [sx, sz] = turnPoint(frames.seatHips[0] * scale, frames.seatHips[1] * scale, seatedYaw);
  const seated = { x: hips.x - sx, z: hips.z - sz, yaw: seatedYaw };
  const startYaw = seatedYaw - frames.turnIn;
  const [dx, dz] = turnPoint(frames.downEnd[0] * scale, frames.downEnd[1] * scale, startYaw);
  const start = { x: hips.x - dx, z: hips.z - dz, yaw: startYaw };
  const [ux, uz] = turnPoint(frames.upEnd[0] * scale, frames.upEnd[1] * scale, seatedYaw);
  const exitYaw = seatedYaw + frames.turnOut;
  const [ix, iz] = turnPoint(frames.idleHips[0] * scale, frames.idleHips[1] * scale, exitYaw);
  const exit = { x: seated.x + ux - ix, z: seated.z + uz - iz, yaw: exitYaw };
  return { start, seated, exit };
}

/** A unit quaternion as x, y, z, w. */
export type Quat = readonly [number, number, number, number];

/**
 * The turn about the vertical (radians, −π to π) that takes `from` to `to`:
 * the two poses of a cut differ by such a turn and nothing else.
 */
export function headingTurn(to: Quat, from: Quat): number {
  // to × conjugate(from)
  const [ax, ay, az, aw] = to;
  const [bx, by, bz, bw] = [-from[0], -from[1], -from[2], from[3]];
  const y = aw * by + ay * bw + az * bx - ax * bz;
  const w = aw * bw - ax * bx - ay * by - az * bz;
  let angle = 2 * Math.atan2(y, w);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  if (angle <= -Math.PI) angle += 2 * Math.PI;
  return angle;
}
