import { type FootAnchor, type FootHold, type HipsAt, type RootTrack, type StepClip, STEP_JOINS, footSettled, newFootAnchor, rootTrack, rootTravel, stepFootAnchor } from '../lib/npc-steps';
import { PEOPLE_CLIPS, type PersonBody, findClip } from './people-model';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * #1204: the step clips without their travel and turn, the root tracks the
 * walker's group follows instead (lib/npc-steps), and the legs solved so a
 * standing foot stays where it was put. Three.js math only, no loading.
 */

const HIPS = 'Bip01_Pelvis';

/** The step clips in people-rb-clips.glb, one set per skeleton like the other everyday clips. */
export const STEP_CLIPS: Readonly<Record<StepClip, StepClip>> = { walkStart: 'walkStart', walkStop: 'walkStop', turnLeft: 'turnLeft', turnRight: 'turnRight' };

/** One step clip ready to play: its clip with the hips kept on the spot, and what was taken out. */
export interface StepMotion {
  clip: ThreeNS.AnimationClip;
  root: RootTrack;
}

/** A body's step clips (`stepMotions`). */
export interface StepMotions {
  start: StepMotion;
  stop: StepMotion;
  turnLeft: StepMotion;
  turnRight: StepMotion;
  /** Where they meet the walk (lib/npc-steps STEP_JOINS), for the body's skeleton. */
  joins: (typeof STEP_JOINS)['female'];
  /**
   * How far the start travels along its way, and how far forward the stop
   * takes the walker from where it is entered (clip units; the walkers
   * follow only its forward travel, `stopAhead`).
   */
  startTravel: number;
  stopTravel: number;
}

const hipsTrack = (clip: ThreeNS.AnimationClip, property: 'position' | 'quaternion') => clip.tracks.find((track) => track.name === `${HIPS}.${property}`) ?? null;

/** The hips (x, z) of a clip at `time`, between its keys. */
function hipsAt(clip: ThreeNS.AnimationClip, time: number): [number, number] | null {
  const track = hipsTrack(clip, 'position');
  if (!track) return null;
  const { times, values } = track;
  const n = times.length;
  if (time <= times[0]!) return [values[0]!, values[2]!];
  if (time >= times[n - 1]!) return [values[(n - 1) * 3]!, values[(n - 1) * 3 + 2]!];
  let i = 1;
  while (times[i]! < time) i++;
  const f = (time - times[i - 1]!) / (times[i]! - times[i - 1]!);
  const at = (k: number) => values[(i - 1) * 3 + k]! + (values[i * 3 + k]! - values[(i - 1) * 3 + k]!) * f;
  return [at(0), at(2)];
}

/**
 * A clip without its root: the hips' travel and turn taken out
 * (Three's rotation about y), so the group carries them. A copy; the other
 * tracks are shared.
 */
function withoutRoot(THREE: ThreeModule, clip: ThreeNS.AnimationClip, root: RootTrack): ThreeNS.AnimationClip {
  const position = hipsTrack(clip, 'position')!;
  const quaternion = hipsTrack(clip, 'quaternion')!;
  const local = position.clone();
  const turned = quaternion.clone();
  const sample = { x: 0, z: 0, yaw: 0 };
  const turn = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < local.times.length; i++) {
    sampleAt(root, local.times[i]!, sample);
    const dx = local.values[i * 3]! - sample.x;
    const dz = local.values[i * 3 + 2]! - sample.z;
    const cos = Math.cos(-sample.yaw);
    const sin = Math.sin(-sample.yaw);
    local.values[i * 3] = dx * cos + dz * sin;
    local.values[i * 3 + 2] = -dx * sin + dz * cos;
  }
  for (let i = 0; i < turned.times.length; i++) {
    sampleAt(root, turned.times[i]!, sample);
    turn.setFromAxisAngle(up, -sample.yaw);
    q.fromArray(turned.values, i * 4).premultiply(turn);
    q.toArray(turned.values, i * 4);
  }
  const made = clip.clone();
  // Its own name: a walker given a new body keeps this clip (people-model `findClip` finds only the raw one).
  made.name = `${clip.name}@inPlace`;
  made.tracks = clip.tracks.map((track) => (track === position ? local : track === quaternion ? turned : track));
  return made;
}

function sampleAt(root: RootTrack, t: number, out: { x: number; z: number; yaw: number }): void {
  const { times } = root;
  const n = times.length;
  if (t <= times[0]!) {
    out.x = root.x[0]!;
    out.z = root.z[0]!;
    out.yaw = root.yaw[0]!;
    return;
  }
  if (t >= times[n - 1]!) {
    out.x = root.x[n - 1]!;
    out.z = root.z[n - 1]!;
    out.yaw = root.yaw[n - 1]!;
    return;
  }
  let i = 1;
  while (times[i]! < t) i++;
  const f = (t - times[i - 1]!) / (times[i]! - times[i - 1]!);
  out.x = root.x[i - 1]! + (root.x[i]! - root.x[i - 1]!) * f;
  out.z = root.z[i - 1]! + (root.z[i]! - root.z[i - 1]!) * f;
  out.yaw = root.yaw[i - 1]! + (root.yaw[i]! - root.yaw[i - 1]!) * f;
}

/** One clip's motion, its root pinned to the hips its neighbours show at the cuts. */
function motion(THREE: ThreeModule, clip: ThreeNS.AnimationClip, from: HipsAt | null, to: HipsAt | null): StepMotion | null {
  const position = hipsTrack(clip, 'position');
  const quaternion = hipsTrack(clip, 'quaternion');
  if (!position || !quaternion || position.times.length !== quaternion.times.length) return null;
  const root = rootTrack(position.times, position.values, quaternion.values, from, to);
  return { clip: withoutRoot(THREE, clip, root), root };
}

const made = new WeakMap<readonly ThreeNS.AnimationClip[], StepMotions | null>();

/**
 * A body's step clips without their root, and the roots (#1204). The start
 * leaves the idle's hips where they are and ends on the walk's at the
 * matching step; the stop is entered on the walk's hips and ends on the
 * idle's; a turn starts and ends on the idle's, turned. Null for a body
 * without them (the clips file not in, or an older one). Cached per clip
 * set: bodies on a skeleton share it.
 */
export function stepMotions(THREE: ThreeModule, body: PersonBody): StepMotions | null {
  if (made.has(body.animations)) return made.get(body.animations)!;
  const clip = (name: string) => findClip(body, name);
  const walk = clip(PEOPLE_CLIPS.walk);
  const idle = clip(PEOPLE_CLIPS.idle);
  const start = clip(STEP_CLIPS.walkStart);
  const stop = clip(STEP_CLIPS.walkStop);
  const left = clip(STEP_CLIPS.turnLeft);
  const right = clip(STEP_CLIPS.turnRight);
  let result: StepMotions | null = null;
  if (walk && idle && start && stop && left && right) {
    const joins = STEP_JOINS[body.skeleton];
    const idleHips = hipsAt(idle, 0);
    const walkIn = hipsAt(walk, joins.startWalkAt);
    const walkOut = hipsAt(walk, joins.stopWalkAt);
    if (idleHips && walkIn && walkOut) {
      const idleCut = (time: number): HipsAt => ({ time, hips: idleHips });
      const motions = {
        start: motion(THREE, start, idleCut(0), { time: start.duration, hips: walkIn }),
        stop: motion(THREE, stop, { time: joins.stopFrom, hips: walkOut }, idleCut(stop.duration)),
        turnLeft: motion(THREE, left, idleCut(0), idleCut(left.duration)),
        turnRight: motion(THREE, right, idleCut(0), idleCut(right.duration)),
      };
      if (motions.start && motions.stop && motions.turnLeft && motions.turnRight) {
        result = {
          start: motions.start,
          stop: motions.stop,
          turnLeft: motions.turnLeft,
          turnRight: motions.turnRight,
          joins,
          startTravel: rootTravel(motions.start.root, 0, motions.start.root.duration),
          stopTravel: stopAhead(motions.stop.root, joins.stopFrom),
        };
      }
    }
  }
  made.set(body.animations, result);
  return result;
}

const fromScratch = { x: 0, z: 0, yaw: 0 };
const toScratch = { x: 0, z: 0, yaw: 0 };

/**
 * How a step clip moves the walker from clip time `from` to `to`, in the
 * walker's own frame at `from` (clip units; `forward` along its facing,
 * `side` to its left, Three's +x when it faces +z) and how far it turns.
 */
/** How far forward (clip units) a step's root goes from clip time `from` to its end. */
export function stopAhead(root: RootTrack, from: number): number {
  return rootStep(root, from, root.duration, aheadScratch).forward;
}
const aheadScratch = { forward: 0, side: 0, turn: 0 };

export function rootStep(root: RootTrack, from: number, to: number, out: { forward: number; side: number; turn: number }): { forward: number; side: number; turn: number } {
  sampleAt(root, from, fromScratch);
  sampleAt(root, to, toScratch);
  const dx = toScratch.x - fromScratch.x;
  const dz = toScratch.z - fromScratch.z;
  const cos = Math.cos(-fromScratch.yaw);
  const sin = Math.sin(-fromScratch.yaw);
  out.side = dx * cos + dz * sin;
  out.forward = -dx * sin + dz * cos;
  out.turn = toScratch.yaw - fromScratch.yaw;
  return out;
}

/** A turn's whole turn (radians, Three's sense). */
export function wholeTurn(motion: StepMotion): number {
  return motion.root.yaw[motion.root.yaw.length - 1]!;
}

/** The leg bones of one side. */
interface Leg {
  thigh: ThreeNS.Object3D;
  calf: ThreeNS.Object3D;
  foot: ThreeNS.Object3D;
  toe: ThreeNS.Object3D;
}

/** A walker's feet: its legs and how each foot is held. */
export interface WalkerFeet {
  legs: readonly [Leg, Leg];
  anchors: [FootAnchor, FootAnchor];
  /**
   * The legs' turns as the clip had them, kept while a leg is moved. The
   * mixer writes a bone only when its clip value changes, so a held clip
   * (one that has ended, clamped) would leave the moved leg in place:
   * `restoreLegs` puts the clip's back before each mixer update.
   */
  posed: ThreeNS.Quaternion[];
  moved: boolean;
}

/**
 * Where a heel (the ankle) and a ball (the toe joint) are when they stand,
 * in the reference rig's metres at 1.75 m: the idle has them at 0.10 to
 * 0.11 m and 0 to 0.01 m.
 */
export const HEEL_STANDS = 0.1;
export const BALL_STANDS = 0.01;

const legsOf = new WeakMap<ThreeNS.Object3D, WalkerFeet | null>();

/** A person's feet (`clonePerson`'s root), looked up once; null for a body without the leg bones. */
export function walkerFeet(person: ThreeNS.Object3D): WalkerFeet | null {
  if (legsOf.has(person)) return legsOf.get(person)!;
  const leg = (side: 'L' | 'R'): Leg | null => {
    const thigh = person.getObjectByName(`Bip01_${side}_Thigh`);
    const calf = person.getObjectByName(`Bip01_${side}_Calf`);
    const foot = person.getObjectByName(`Bip01_${side}_Foot`);
    const toe = person.getObjectByName(`Bip01_${side}_Toe0`);
    return thigh?.parent && calf && foot && toe ? { thigh, calf, foot, toe } : null;
  };
  const left = leg('L');
  const right = leg('R');
  const feet =
    left && right
      ? {
          legs: [left, right] as const,
          anchors: [newFootAnchor(), newFootAnchor()] as [FootAnchor, FootAnchor],
          posed: [left, right].flatMap((leg) => [leg.thigh.quaternion.clone(), leg.calf.quaternion.clone(), leg.foot.quaternion.clone()]),
          moved: false,
        }
      : null;
  legsOf.set(person, feet);
  return feet;
}

/** Puts the legs back as the clip had them (see `WalkerFeet.posed`); call before the mixer updates. */
export function restoreLegs(feet: WalkerFeet): void {
  if (!feet.moved) return;
  feet.legs.forEach((leg, side) => {
    leg.thigh.quaternion.copy(feet.posed[side * 3]!);
    leg.calf.quaternion.copy(feet.posed[side * 3 + 1]!);
    leg.foot.quaternion.copy(feet.posed[side * 3 + 2]!);
  });
  feet.moved = false;
}

/** Lets both feet go at once (a new body, a cut that moves the walker). */
export function releaseFeet(feet: WalkerFeet): void {
  feet.anchors[0] = newFootAnchor();
  feet.anchors[1] = newFootAnchor();
}

// Scratch, so a frame allocates nothing: made from a bone's own vectors (no three.js module needed).
interface Scratch {
  heel: ThreeNS.Vector3;
  ball: ThreeNS.Vector3;
  hip: ThreeNS.Vector3;
  knee: ThreeNS.Vector3;
  goal: ThreeNS.Vector3;
  a: ThreeNS.Vector3;
  b: ThreeNS.Vector3;
  axis: ThreeNS.Vector3;
  scale: ThreeNS.Vector3;
  turn: ThreeNS.Quaternion;
  parentQ: ThreeNS.Quaternion;
  thighQ: ThreeNS.Quaternion;
  calfQ: ThreeNS.Quaternion;
  footQ: ThreeNS.Quaternion;
  inverse: ThreeNS.Quaternion;
}
let scratch: Scratch | null = null;

function vectors(bone: ThreeNS.Object3D): Scratch {
  const v = () => bone.position.clone();
  const q = () => bone.quaternion.clone();
  return (scratch ??= { heel: v(), ball: v(), hip: v(), knee: v(), goal: v(), a: v(), b: v(), axis: v(), scale: v(), turn: q(), parentQ: q(), thighQ: q(), calfQ: q(), footQ: q(), inverse: q() });
}

/** A world rotation `turn` given to `bone`, whose parent's world rotation is `parentQ` and its own `boneQ` (updated). */
function turnBone(bone: ThreeNS.Object3D, turn: ThreeNS.Quaternion, parentQ: ThreeNS.Quaternion, boneQ: ThreeNS.Quaternion, inverse: ThreeNS.Quaternion): void {
  boneQ.premultiply(turn);
  bone.quaternion.copy(inverse.copy(parentQ).invert().multiply(boneQ));
}

/**
 * Moves one leg's ankle by (`shiftX`, `lift`, `shiftZ`) in the world, the foot
 * keeping its turn: the knee bends or straightens to the new reach (about
 * its own hinge), then the thigh swings the ankle onto it. Matrices must be
 * current; the leg's are updated after.
 */
function reach(leg: Leg, shiftX: number, shiftZ: number, lift: number): void {
  const s = vectors(leg.thigh);
  leg.thigh.matrixWorld.decompose(s.hip, s.thighQ, s.scale);
  leg.calf.matrixWorld.decompose(s.knee, s.calfQ, s.scale);
  leg.foot.matrixWorld.decompose(s.heel, s.footQ, s.scale);
  leg.thigh.parent!.matrixWorld.decompose(s.a, s.parentQ, s.scale);
  s.goal.set(s.heel.x + shiftX, s.heel.y + lift, s.heel.z + shiftZ);
  const upper = s.a.subVectors(s.knee, s.hip).length();
  const lower = s.b.subVectors(s.heel, s.knee).length();
  const wanted = Math.min(upper + lower - 1e-4, Math.max(Math.abs(upper - lower) + 1e-4, s.goal.distanceTo(s.hip)));
  // The knee: from the angle it has to the one that reaches.
  s.a.subVectors(s.hip, s.knee);
  s.b.subVectors(s.heel, s.knee);
  s.axis.crossVectors(s.a, s.b);
  const hinge = s.axis.length();
  if (hinge > 1e-6) {
    s.axis.divideScalar(hinge);
    const now = s.a.angleTo(s.b);
    const cos = (upper * upper + lower * lower - wanted * wanted) / (2 * upper * lower);
    const bend = Math.acos(Math.min(1, Math.max(-1, cos))) - now;
    s.turn.setFromAxisAngle(s.axis, bend);
    turnBone(leg.calf, s.turn, s.thighQ, s.calfQ, s.inverse);
    // The ankle where the bent knee puts it.
    s.heel.sub(s.knee).applyQuaternion(s.turn).add(s.knee);
  }
  // The thigh: swing the hip-to-ankle line onto the hip-to-goal one.
  s.a.subVectors(s.heel, s.hip).normalize();
  s.b.subVectors(s.goal, s.hip).normalize();
  s.turn.setFromUnitVectors(s.a, s.b);
  s.inverse.copy(s.calfQ);
  turnBone(leg.thigh, s.turn, s.parentQ, s.thighQ, s.calfQ);
  // The calf turned with the thigh; the foot keeps the turn the clip gave it.
  s.inverse.premultiply(s.turn);
  leg.foot.quaternion.copy(s.calfQ.copy(s.inverse).invert().multiply(s.footQ));
  leg.thigh.updateMatrixWorld(true);
}

/**
 * One frame of the feet (#1204), after the clip and the group have moved:
 * a foot whose heel or ball is down stays where it came down, the leg
 * reaching for it; a lifted foot eases back to the clip's path. `groundY`:
 * the floor under the walker; `hold`: lib/npc-steps `stepFootAnchor`'s. Updates `group`'s matrices. True
 * while a foot is still held or easing back.
 */
export function lockFeet(group: ThreeNS.Object3D, person: ThreeNS.Object3D, feet: WalkerFeet, groundY: number, delta: number, hold: FootHold): boolean {
  const s = vectors(feet.legs[0].thigh);
  group.updateMatrixWorld(true);
  // The person's world scale: clip metres at 1.75 m to the world's.
  const size = person.matrixWorld.getMaxScaleOnAxis();
  let busy = false;
  for (let side = 0; side < 2; side++) {
    const leg = feet.legs[side]!;
    const anchor = feet.anchors[side]!;
    s.heel.setFromMatrixPosition(leg.foot.matrixWorld);
    s.ball.setFromMatrixPosition(leg.toe.matrixWorld);
    const heelUp = (s.heel.y - groundY) / size - HEEL_STANDS;
    const ballUp = (s.ball.y - groundY) / size - BALL_STANDS;
    stepFootAnchor(anchor, s.heel.x, s.heel.z, heelUp, s.ball.x, s.ball.z, ballUp, delta, hold);
    if (Math.hypot(anchor.shiftX, anchor.shiftZ) > 1e-4 || anchor.lift > 1e-4) {
      if (!feet.moved) {
        feet.legs.forEach((each, i) => {
          feet.posed[i * 3]!.copy(each.thigh.quaternion);
          feet.posed[i * 3 + 1]!.copy(each.calf.quaternion);
          feet.posed[i * 3 + 2]!.copy(each.foot.quaternion);
        });
        feet.moved = true;
      }
      reach(leg, anchor.shiftX, anchor.shiftZ, anchor.lift * size);
    }
    if (!footSettled(anchor)) busy = true;
  }
  // A leg moved this frame must be put back before the next mixer update (`restoreLegs`).
  return busy || feet.moved;
}
