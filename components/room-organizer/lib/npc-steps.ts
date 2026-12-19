/**
 * Walkers setting off, stopping and turning with the library's own clips
 * (#1204): `walkStart`, `walkStop`, `turnLeft` and `turnRight` carry their
 * travel and their turn in the hips. Here that motion is taken out of the
 * hips as a root track the walker's group follows (so the walker goes where
 * the body goes), the clips are joined to the walk at matching steps, the
 * last stretch of a route is fitted so the stop ends on the spot, and the
 * feet are pinned to the floor while they stand (`stepFootAnchor`; the leg
 * is solved in three/walker-feet). Pure: numbers in, numbers out.
 */
import type { Skeleton } from './person-measures';

/** The step clips, by the names the build gives them (scripts/build-people-rocketbox.mjs). */
export type StepClip = 'walkStart' | 'walkStop' | 'turnLeft' | 'turnRight';

/**
 * Where the step clips meet the walk, per skeleton, in clip seconds:
 * measured on the legs (feet, toes and knees about the hips, the heading
 * taken out) over every frame of each clip against every phase of the walk.
 * `startWalkAt`: the walk's time that matches the start's last frame.
 * `stopFrom`: where the stop is entered, and `stopWalkAt`: the walk's time
 * that matches it. Checked against the clips by three/walker-feet.test.ts.
 */
export const STEP_JOINS: Readonly<Record<Skeleton, { startWalkAt: number; stopFrom: number; stopWalkAt: number }>> = {
  female: { startWalkAt: 0.03, stopFrom: 0.3, stopWalkAt: 0.37 },
  male: { startWalkAt: 0.58, stopFrom: 0.17, stopWalkAt: 0.82 },
};

/** Seconds the start fades into the walk, and the walk into the stop. */
export const STEP_FADE = 0.25;
/** The turns play a little faster than the library's, which stands a while at either end. */
export const TURN_PACE = 1.25;
/** A turn this far (radians) or further, up to `TURN_MAX`, is a quarter turn clip, stretched or shrunk to it. */
export const TURN_MIN = (50 * Math.PI) / 180;
export const TURN_MAX = (130 * Math.PI) / 180;
/** Setting off with the route this far round from the facing or less is a start straight away; further, a turn first. */
export const START_ANGLE = (35 * Math.PI) / 180;
/** Whether a walker whose route leaves `turn` radians off its facing sets off with the start straight away (else it turns first). */
export const setsOffStraight = (turn: number): boolean => Math.abs(turn) <= START_ANGLE;
/** How long (s) a standing foot stays held once the step and the fitted strides are over: the stand clips seldom lift a foot. */
export const FEET_KEEP = 0.5;
/**
 * How much longer or shorter the last strides and the stop's steps may be
 * to end on the spot: the feet are pinned, the legs reach for it.
 */
export const STRIDE_MIN = 0.8;
export const STRIDE_MAX = 1.2;
/** A route shorter than the start's travel and this much more sets off with the old fade. */
export const START_ROOM = 0.6;

/** The travel and turn taken out of a clip's hips, at its keys (clip units, the clip's first frame's facing). */
export interface RootTrack {
  times: Float32Array;
  x: Float32Array;
  z: Float32Array;
  /** Radians, Three's rotation about y. */
  yaw: Float32Array;
  duration: number;
}

/** A unit quaternion as x, y, z, w. */
type Quat = readonly [number, number, number, number];

/** The turn about the vertical (radians) that takes `from` to `to` (as lib/table-sit's `headingTurn`, unwrapped by the caller). */
function yawBetween(to: Quat, from: Quat): number {
  const [ax, ay, az, aw] = to;
  const [bx, by, bz, bw] = [-from[0], -from[1], -from[2], from[3]];
  const y = aw * by + ay * bw + az * bx - ax * bz;
  const w = aw * bw - ax * bx - ay * by - az * bz;
  return Math.atan2(y, w) * 2;
}

const quatAt = (q: ArrayLike<number>, i: number): Quat => [q[i * 4]!, q[i * 4 + 1]!, q[i * 4 + 2]!, q[i * 4 + 3]!];

/** A centred moving average over `window` seconds of evenly spaced keys, the ends held. */
function smooth(times: ArrayLike<number>, values: ArrayLike<number>, window: number): Float32Array {
  const n = values.length;
  const out = new Float32Array(n);
  const step = n > 1 ? (times[n - 1]! - times[0]!) / (n - 1) : 1;
  const reach = Math.max(0, Math.round(window / 2 / step));
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = i - reach; j <= i + reach; j++) sum += values[Math.min(n - 1, Math.max(0, j))]!;
    out[i] = sum / (2 * reach + 1);
  }
  return out;
}

/** Where the hips must be, as the clip's neighbours have them, at a cut. */
export interface HipsAt {
  /** Clip seconds. */
  time: number;
  /** The hips (x, z) the clip without its root must show there. */
  hips: readonly [number, number];
}

/**
 * The root track of a clip: its hips' travel smoothed over a step (the sway
 * stays in the clip) and, when it turns (over 30°), its heading likewise,
 * scaled to end on the clip's whole turn. Pinned at the cuts: at `from` the
 * clip without its root shows the hips where the clip before it has them,
 * at `to` where the clip after it does, so a cut moves nothing.
 * `positions` x, y, z and `quaternions` x, y, z, w per key of `times`.
 */
export function rootTrack(
  times: ArrayLike<number>,
  positions: ArrayLike<number>,
  quaternions: ArrayLike<number>,
  from: HipsAt | null,
  to: HipsAt | null,
  window = 0.6
): RootTrack {
  const n = times.length;
  const rawYaw = new Float32Array(n);
  const q0 = quatAt(quaternions, 0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    let yaw = yawBetween(quatAt(quaternions, i), q0);
    // Unwrapped, so a turn through ±180° stays continuous.
    while (yaw - last > Math.PI) yaw -= 2 * Math.PI;
    while (yaw - last < -Math.PI) yaw += 2 * Math.PI;
    rawYaw[i] = yaw;
    last = yaw;
  }
  const total = rawYaw[n - 1]!;
  const yaw = new Float32Array(n);
  if (Math.abs(total) > Math.PI / 6) {
    const s = smooth(times, rawYaw, window);
    const span = s[n - 1]! - s[0]!;
    for (let i = 0; i < n; i++) yaw[i] = span !== 0 ? ((s[i]! - s[0]!) / span) * total : 0;
  }
  const hx = new Float32Array(n);
  const hz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    hx[i] = positions[i * 3]!;
    hz[i] = positions[i * 3 + 2]!;
  }
  const sx = smooth(times, hx, window);
  const sz = smooth(times, hz, window);
  const duration = times[n - 1]!;
  const at = (series: Float32Array, t: number) => sampleSeries(times, series, t);
  // The root that puts the hips at `hips` in the clip without it: hips − R(yaw)·local.
  const pinned = (cut: HipsAt): [number, number] => {
    const turn = at(yaw, cut.time);
    const [lx, lz] = cut.hips;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    return [at(hx, cut.time) - (lx * cos + lz * sin), at(hz, cut.time) - (-lx * sin + lz * cos)];
  };
  const tA = from?.time ?? 0;
  const tB = to?.time ?? duration;
  const [ax, az] = from ? pinned(from) : [at(sx, tA), at(sz, tA)];
  const [bx, bz] = to ? pinned(to) : [at(sx, tB), at(sz, tB)];
  const fixA = [ax - at(sx, tA), az - at(sz, tA)];
  const fixB = [bx - at(sx, tB), bz - at(sz, tB)];
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = tB > tA ? Math.min(1, Math.max(0, (times[i]! - tA) / (tB - tA))) : 0;
    x[i] = sx[i]! + (1 - u) * fixA[0]! + u * fixB[0]!;
    z[i] = sz[i]! + (1 - u) * fixA[1]! + u * fixB[1]!;
  }
  return { times: Float32Array.from(times), x, z, yaw, duration };
}

/** A series at `t`, linearly between its keys, held past the ends. */
function sampleSeries(times: ArrayLike<number>, values: ArrayLike<number>, t: number): number {
  const n = times.length;
  if (t <= times[0]!) return values[0]!;
  if (t >= times[n - 1]!) return values[n - 1]!;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid]! <= t) lo = mid;
    else hi = mid;
  }
  const f = (t - times[lo]!) / (times[hi]! - times[lo]!);
  return values[lo]! + (values[hi]! - values[lo]!) * f;
}

/** A root track at `t` into `out` (clip units, radians). */
export function sampleRoot(track: RootTrack, t: number, out: { x: number; z: number; yaw: number }): { x: number; z: number; yaw: number } {
  out.x = sampleSeries(track.times, track.x, t);
  out.z = sampleSeries(track.times, track.z, t);
  out.yaw = sampleSeries(track.times, track.yaw, t);
  return out;
}

/** How far a root track travels between two times (clip units). */
export function rootTravel(track: RootTrack, from: number, to: number): number {
  // Summed along the keys, so a curve counts its length.
  let length = 0;
  let px = sampleSeries(track.times, track.x, from);
  let pz = sampleSeries(track.times, track.z, from);
  for (let i = 0; i < track.times.length; i++) {
    const t = track.times[i]!;
    if (t <= from) continue;
    const at = Math.min(t, to);
    const x = sampleSeries(track.times, track.x, at);
    const z = sampleSeries(track.times, track.z, at);
    length += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
    if (t >= to) break;
  }
  return length;
}

/** The quarter turn for a turn of `angle` radians (Three's sense), and how much of its turn to use; null outside the turns' range. */
export function quarterTurnFor(angle: number, leftTurn: number, rightTurn: number): { clip: 'turnLeft' | 'turnRight'; scale: number } | null {
  const size = Math.abs(angle);
  if (size < TURN_MIN || size > TURN_MAX) return null;
  const clip = Math.sign(angle) === Math.sign(leftTurn) ? 'turnLeft' : 'turnRight';
  const whole = clip === 'turnLeft' ? leftTurn : rightTurn;
  if (Math.sign(whole) !== Math.sign(angle) || whole === 0) return null;
  return { clip, scale: angle / whole };
}

/**
 * The last strides before a stop (#1204): how much to stretch or shrink
 * them so the walk reaches the stop's entry step just as the stop's own
 * travel would end on the spot. `remaining`: metres to the spot; `toEntry`:
 * metres the walk covers before its next entry step; `cycle`: metres a
 * whole walk cycle covers; `stop`: the stop's travel from its entry.
 * The scale nearest 1 within STRIDE_MIN..STRIDE_MAX over the next few
 * cycles, or null when none fits (the old fade then stops the walker).
 */
export function approachStride(remaining: number, toEntry: number, cycle: number, stop: number): number | null {
  const left = remaining - stop;
  if (left < 0 || cycle <= 0) return null;
  let best: number | null = null;
  for (let n = 0; n < 4; n++) {
    const span = toEntry + n * cycle;
    if (span < 0.05) continue;
    const scale = left / span;
    if (scale < STRIDE_MIN || scale > STRIDE_MAX) continue;
    if (best === null || Math.abs(scale - 1) < Math.abs(best - 1)) best = scale;
  }
  return best;
}

/** A foot held on the floor (#1204): which of its points stands, where, and how far the leg is moved to keep it there. */
export interface FootAnchor {
  /** 0 in the air (or stepping), 1 the heel down, 2 the ball down. */
  on: 0 | 1 | 2;
  pinX: number;
  pinZ: number;
  /** The shift (world x, z) the ankle is given this frame. */
  shiftX: number;
  shiftZ: number;
  /** How far (m) the foot is lifted this frame: a step the clip drags along the floor clears it. */
  lift: number;
  /** Where the clip had the heel and the ball last frame (NaN before the first). */
  lastHeelX: number;
  lastHeelZ: number;
  lastBallX: number;
  lastBallZ: number;
}

export function newFootAnchor(): FootAnchor {
  return { on: 0, pinX: 0, pinZ: 0, shiftX: 0, shiftZ: 0, lift: 0, lastHeelX: Number.NaN, lastHeelZ: Number.NaN, lastBallX: Number.NaN, lastBallZ: Number.NaN };
}

/** Seconds a lifted foot takes to go back to where the clip has it (a third of the way per this). */
export const FOOT_RELEASE = 0.12;
/**
 * A foot the clip moves faster than this (m/s) is stepping, even low:
 * the library's turns slide a foot round along the floor. It is let go
 * and lifted `FOOT_LIFT` (m) at once, set down again over `LIFT_EASE` s.
 */
export const STEP_SPEED = 0.45;
/** A standing foot is let go to step only once the clip has it this far (m) from where it stands. */
export const STEP_AWAY = 0.05;
export const FOOT_LIFT = 0.04;
export const LIFT_EASE = 0.05;

/** How feet are held this frame (`stepFootAnchor`). */
export type FootHold = 'new' | 'keep' | 'none';

/** How far (m, at 1.75 m) above where it stands a heel or a ball may be and still count as down. */
export const HEEL_DOWN = 0.03;
export const BALL_DOWN = 0.025;
/** The other point of a held foot takes over only once it is this much (m) lower than the one held. */
const ANCHOR_SWAP = 0.01;

/**
 * One frame of a foot's anchor, from where the clip puts its heel (the
 * ankle) and its ball this frame, and how high each is above where it
 * stands (m): the lower of the two that is down holds the foot. A point that
 * comes down is pinned where it shows (shift included, so nothing jumps);
 * while it stays down the shift keeps it there; the ball takes over from
 * the heel as the foot rolls; a lifted foot eases back to the clip's path.
 * A foot the clip sweeps along the floor (`STEP_SPEED`) is stepping: let go
 * and lifted clear. `hold`: 'new' pins any foot that comes down (a step
 * plays); 'keep' pins no new one (the step is over: a standing foot stays
 * until it lifts, then the clip has it again); 'none' lets every foot ease
 * back to the clip's (the walker sits down, or the like).
 */
export function stepFootAnchor(
  foot: FootAnchor,
  heelX: number,
  heelZ: number,
  heelUp: number,
  ballX: number,
  ballZ: number,
  ballUp: number,
  delta: number,
  hold: FootHold = 'new'
): FootAnchor {
  const heelLow = heelUp < HEEL_DOWN;
  const ballLow = ballUp < BALL_DOWN;
  const speed =
    delta > 0 && !Number.isNaN(foot.lastHeelX)
      ? Math.max(Math.hypot(heelX - foot.lastHeelX, heelZ - foot.lastHeelZ), Math.hypot(ballX - foot.lastBallX, ballZ - foot.lastBallZ)) / delta
      : 0;
  foot.lastHeelX = heelX;
  foot.lastHeelZ = heelZ;
  foot.lastBallX = ballX;
  foot.lastBallZ = ballZ;
  // A standing foot the clip drags off only a little is still standing (the clip's own slide).
  const stepping = speed > STEP_SPEED && (foot.on === 0 || Math.hypot(foot.shiftX, foot.shiftZ) > STEP_AWAY);
  const raise = (heelLow || ballLow) && stepping ? FOOT_LIFT : 0;
  // Up at once (the foot must not sweep the floor), down eased.
  foot.lift = raise >= foot.lift ? raise : raise + (foot.lift - raise) * Math.exp(-delta / LIFT_EASE);
  // The lower point holds; the one holding keeps it until the other is clearly lower (no flicker).
  const lower: 1 | 2 = foot.on === 1 ? (ballUp < heelUp - ANCHOR_SWAP ? 2 : 1) : foot.on === 2 ? (heelUp < ballUp - ANCHOR_SWAP ? 1 : 2) : ballUp <= heelUp ? 2 : 1;
  const on: 0 | 1 | 2 = stepping ? 0 : lower === 2 ? (ballLow ? 2 : heelLow ? 1 : 0) : heelLow ? 1 : ballLow ? 2 : 0;
  if (on === 0 || hold === 'none' || (foot.on === 0 && hold === 'keep')) {
    foot.on = 0;
    const keep = Math.exp(-delta / FOOT_RELEASE);
    foot.shiftX *= keep;
    foot.shiftZ *= keep;
    return foot;
  }
  const px = on === 2 ? ballX : heelX;
  const pz = on === 2 ? ballZ : heelZ;
  if (foot.on !== on) {
    foot.on = on;
    foot.pinX = px + foot.shiftX;
    foot.pinZ = pz + foot.shiftZ;
  }
  foot.shiftX = foot.pinX - px;
  foot.shiftZ = foot.pinZ - pz;
  return foot;
}

/** Whether a foot's shift is small enough to drop (metres). */
export function footSettled(foot: FootAnchor): boolean {
  return foot.on === 0 && Math.hypot(foot.shiftX, foot.shiftZ) < 0.002 && foot.lift < 0.002;
}
