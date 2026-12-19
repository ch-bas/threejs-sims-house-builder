import { describe, expect, it } from 'vitest';
import {
  BALL_DOWN,
  FOOT_LIFT,
  STRIDE_MAX,
  STRIDE_MIN,
  TURN_MAX,
  TURN_MIN,
  approachStride,
  footSettled,
  newFootAnchor,
  quarterTurnFor,
  rootTrack,
  rootTravel,
  sampleRoot,
  setsOffStraight,
  stepFootAnchor,
} from './npc-steps';

// #1204: the step clips' root, the stride fitting before a stop, and the feet held.

/** A clip's hips: `keys` keys at 15 a second, going `travel(t)` forward with a sway, turning by `turn(t)` (radians about y). */
function hips(keys: number, travel: (t: number) => number, turn: (t: number) => number = () => 0) {
  const times: number[] = [];
  const positions: number[] = [];
  const quaternions: number[] = [];
  for (let i = 0; i < keys; i++) {
    const t = i / 15;
    times.push(t);
    positions.push(0.03 * Math.sin(t * 2 * Math.PI), 0.92, travel(t));
    const half = turn(t) / 2;
    quaternions.push(0, Math.sin(half), 0, Math.cos(half));
  }
  return { times, positions, quaternions };
}

describe('rootTrack', () => {
  it('takes the travel out of a start and leaves the sway in the clip', () => {
    const { times, positions, quaternions } = hips(16, (t) => 0.8 * t * t);
    const root = rootTrack(times, positions, quaternions, { time: 0, hips: [0, 0] }, null);
    const at = { x: 0, z: 0, yaw: 0 };
    // Pinned at the start: the clip without its root starts on the idle's hips.
    sampleRoot(root, 0, at);
    expect(at.x).toBeCloseTo(0, 6);
    expect(at.z).toBeCloseTo(0, 6);
    // Forward all the way, no turn.
    expect(root.z[root.z.length - 1]).toBeGreaterThan(0.6);
    expect(Math.max(...root.yaw.map(Math.abs))).toBe(0);
    // Smoother than the hips: the sway stays in the clip.
    expect(Math.max(...root.x.map(Math.abs))).toBeLessThan(0.02);
    expect(rootTravel(root, 0, root.duration)).toBeGreaterThan(0.6);
  });

  it('ends a turn on its whole turn, the hips where the next clip has them', () => {
    const quarter = Math.PI / 2;
    const { times, positions, quaternions } = hips(30, () => 0, (t) => quarter * Math.min(1, Math.max(0, (t - 0.4) / 1.2)));
    const end = times[times.length - 1]!;
    const root = rootTrack(times, positions, quaternions, { time: 0, hips: [0, 0] }, { time: end, hips: [0, 0] });
    expect(root.yaw[0]).toBeCloseTo(0, 6);
    expect(root.yaw[root.yaw.length - 1]).toBeCloseTo(quarter, 5);
    // It turns one way only.
    for (let i = 1; i < root.yaw.length; i++) expect(root.yaw[i]!).toBeGreaterThanOrEqual(root.yaw[i - 1]! - 1e-6);
    // The root ends on the hips less the next clip's (here, none): the last key's hips.
    expect(root.x[root.x.length - 1]).toBeCloseTo(positions[positions.length - 3]!, 5);
  });
});

describe('quarterTurnFor', () => {
  it('picks the clip turning the same way and scales it to the turn', () => {
    expect(quarterTurnFor(Math.PI / 2, 1.5, -1.6)).toEqual({ clip: 'turnLeft', scale: Math.PI / 2 / 1.5 });
    expect(quarterTurnFor(-1, 1.5, -1.6)).toEqual({ clip: 'turnRight', scale: 1 / 1.6 });
  });

  it('leaves small turns and about-turns to the old turn', () => {
    expect(quarterTurnFor(TURN_MIN * 0.9, 1.5, -1.5)).toBeNull();
    expect(quarterTurnFor(-TURN_MAX * 1.05, 1.5, -1.5)).toBeNull();
  });
});

describe('approachStride', () => {
  it('fits the strides to reach the stop just where its travel ends on the spot', () => {
    // 3.2 m to go, the stop takes 0.5, the entry step 0.4 m ahead, a cycle of 1.4 m.
    const stride = approachStride(3.2, 0.4, 1.4, 0.5)!;
    expect(stride).toBeGreaterThanOrEqual(STRIDE_MIN);
    expect(stride).toBeLessThanOrEqual(STRIDE_MAX);
    // Some whole number of cycles at that stride covers the rest.
    const cycles = (2.7 / stride - 0.4) / 1.4;
    expect(Math.abs(cycles - Math.round(cycles))).toBeLessThan(1e-9);
    expect(Math.abs(stride - 1)).toBeLessThan(0.2);
  });

  it('stretches or shortens by a fifth at most', () => {
    // One cycle at 0.75 would end it on the spot: too short a stride. Two at 1.1 is too long; three would be 0.85.
    // 0.4 m to the entry, a 1.4 m cycle, a 0.5 m stop: remaining (cycles*1.4 + 0.4)*stride + 0.5.
    expect(approachStride(1.85 * 0.75 + 0.5, 0.4, 1.4, 0.5)).toBeNull();
    expect(approachStride(1.8 * 0.81 + 0.5, 0.4, 1.4, 0.5)).toBeCloseTo(0.81, 9);
    expect(approachStride(1.8 * 1.19 + 0.5, 0.4, 1.4, 0.5)).toBeCloseTo(1.19, 9);
  });

  it('gives up when the spot is closer than the stop, or nothing fits', () => {
    expect(approachStride(0.3, 0.2, 1.4, 0.5)).toBeNull();
    expect(approachStride(0.9, 0.2, 1.4, 0.5)).toBeNull();
  });
});

describe('setsOffStraight', () => {
  it('sets off at once up to 35 degrees round, turns first beyond', () => {
    const degrees = Math.PI / 180;
    expect(setsOffStraight(30 * degrees)).toBe(true);
    expect(setsOffStraight(-30 * degrees)).toBe(true);
    expect(setsOffStraight(40 * degrees)).toBe(false);
    expect(setsOffStraight(-40 * degrees)).toBe(false);
  });
});

describe('stepFootAnchor', () => {
  it('holds a foot where it came down while the clip drags it, and lets it go when it lifts', () => {
    const foot = newFootAnchor();
    stepFootAnchor(foot, 0, 0, 0.01, 0.12, 0, 0, 1 / 30);
    expect(foot.on).toBe(2);
    // The clip slides it 2 cm: the shift takes it back.
    stepFootAnchor(foot, 0.02, 0, 0.01, 0.14, 0, 0, 1 / 30);
    expect(foot.shiftX).toBeCloseTo(-0.02, 9);
    // Lifted: let go, easing back.
    stepFootAnchor(foot, 0.05, 0, 0.1, 0.17, 0, 0.08, 1 / 30);
    expect(foot.on).toBe(0);
    expect(Math.abs(foot.shiftX)).toBeLessThan(0.02);
    for (let i = 0; i < 30; i++) stepFootAnchor(foot, 0.05, 0, 0.1, 0.17, 0, 0.08, 1 / 30);
    expect(footSettled(foot)).toBe(true);
  });

  it('rolls from the heel to the ball without a jump', () => {
    const foot = newFootAnchor();
    // Heel down, toes up.
    stepFootAnchor(foot, 0, 0, 0, 0.12, 0, BALL_DOWN + 0.01, 1 / 30);
    expect(foot.on).toBe(1);
    stepFootAnchor(foot, 0.01, 0, 0, 0.13, 0, 0.004, 1 / 30);
    // The ball came down 1 cm off: it is held where it shows with the heel's shift.
    stepFootAnchor(foot, 0.01, 0, 0.05, 0.13, 0, 0, 1 / 30);
    expect(foot.on).toBe(2);
    expect(foot.pinX).toBeCloseTo(0.12, 9);
  });

  it('lifts a foot the clip sweeps along the floor, at once', () => {
    const foot = newFootAnchor();
    stepFootAnchor(foot, 0, 0, 0, 0.12, 0, 0, 1 / 30);
    // 3 cm a frame (0.9 m/s), still on the floor: held until it is 5 cm off, then let go and lifted.
    let x = 0;
    while (foot.on !== 0 && x < 0.2) {
      x += 0.03;
      stepFootAnchor(foot, x, 0, 0, 0.12 + x, 0, 0, 1 / 30);
    }
    expect(x).toBeLessThan(0.1);
    expect(foot.lift).toBe(FOOT_LIFT);
  });

  it("pins no new foot once the step is over, and lets go of all of them on 'none'", () => {
    const foot = newFootAnchor();
    stepFootAnchor(foot, 0, 0, 0, 0.12, 0, 0, 1 / 30, 'keep');
    expect(foot.on).toBe(0);
    stepFootAnchor(foot, 0, 0, 0, 0.12, 0, 0, 1 / 30, 'new');
    stepFootAnchor(foot, 0.02, 0, 0, 0.14, 0, 0, 1 / 30, 'keep');
    expect(foot.on).toBe(2);
    stepFootAnchor(foot, 0.02, 0, 0, 0.14, 0, 0, 1 / 30, 'none');
    expect(foot.on).toBe(0);
  });
});
