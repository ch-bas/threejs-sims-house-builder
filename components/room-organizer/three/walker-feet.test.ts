import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { STEP_FADE, STEP_JOINS, TURN_PACE } from '../lib/npc-steps';
import { PEOPLE_CLIPS, type PeopleModel, type PersonBody, addSkeletonClips, clonePerson, findClip, preparePeopleModel, releasePeopleGeometry } from './people-model';
import { type StepMotion, type StepMotions, lockFeet, releaseFeet, restoreLegs, rootStep, stepMotions, walkerFeet, wholeTurn } from './walker-feet';

/**
 * #1204: the step clips as the walkers play them, measured. The walker's
 * group follows the clip's root, the feet are held (three/walker-feet), and
 * every frame the feet's world places are recorded. A foot stands on its
 * ball while the ball is within 2 cm of the lowest it gets, else on its
 * heel (the ankle) while that is; its slide is how far the point it stands
 * on drifts across the floor until it lifts or the other takes over. The
 * walk itself, played at its own pace as the walkers do, is measured the
 * same way for comparison.
 */

let model: PeopleModel;

beforeAll(async () => {
  const first = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  const firstModel = preparePeopleModel(THREE, first.scenes, first.animations, cloneSkinned);
  const clips = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-clips.glb'), '');
  model = addSkeletonClips(firstModel, clips.animations);
});

afterAll(() => releasePeopleGeometry());

const FPS = 60;
const DT = 1 / FPS;

interface Walker {
  group: THREE.Group;
  person: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  size: number;
}

function walker(body: PersonBody): Walker {
  const group = new THREE.Group();
  const person = clonePerson(body);
  person.scale.setScalar(1.75 / body.height);
  group.add(person);
  return { group, person, mixer: new THREE.AnimationMixer(person), size: person.scale.x };
}

type Frame = Record<'Lheel' | 'Lball' | 'Rheel' | 'Rball', THREE.Vector3>;

function record(w: Walker, frames: Frame[]): void {
  w.group.updateMatrixWorld(true);
  const at = (name: string) => w.person.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  frames.push({ Lheel: at('Bip01_L_Foot'), Lball: at('Bip01_L_Toe0'), Rheel: at('Bip01_R_Foot'), Rball: at('Bip01_R_Toe0') });
}

/**
 * The worst drift (m) of a standing foot (see the header). `label`: with
 * SLIDES set to a file, the number and where it was are written there (the
 * figures quoted in docs/design-notes.md).
 */
function slide(frames: readonly Frame[], label: string): number {
  let worst = 0;
  let where = '';
  for (const side of ['L', 'R'] as const) {
    const heel = `${side}heel` as const;
    const ball = `${side}ball` as const;
    const heelLow = Math.min(...frames.map((frame) => frame[heel].y)) + 0.02;
    const ballLow = Math.min(...frames.map((frame) => frame[ball].y)) + 0.02;
    let start: THREE.Vector3 | null = null;
    let on: 'heel' | 'ball' | null = null;
    for (const [i, frame] of frames.entries()) {
      const point = frame[ball].y < ballLow ? 'ball' : frame[heel].y < heelLow ? 'heel' : null;
      if (point !== on) start = null;
      on = point;
      if (!point) continue;
      const p = frame[point === 'ball' ? ball : heel];
      start ??= p;
      const d = Math.hypot(p.x - start.x, p.z - start.z);
      if (d > worst) where = `${side}${point} frame ${i}`;
      worst = Math.max(worst, d);
    }
  }
  if (process.env.SLIDES) appendFileSync(process.env.SLIDES, `${label}: ${(worst * 100).toFixed(1)} cm (${where})\n`);
  return worst;
}

const delta = { forward: 0, side: 0, turn: 0 };

/** Moves the group by a step clip's root from `from` to `to`, its travel by `stride`, its turn by `turnScale`. */
function follow(w: Walker, motion: StepMotion, from: number, to: number, stride = 1, turnScale = 1): void {
  rootStep(motion.root, from, to, delta);
  const yaw = w.group.rotation.y;
  const side = delta.side * w.size * stride;
  const forward = delta.forward * w.size * stride;
  w.group.position.x += side * Math.cos(yaw) + forward * Math.sin(yaw);
  w.group.position.z += -side * Math.sin(yaw) + forward * Math.cos(yaw);
  w.group.rotation.y += delta.turn * turnScale;
}

function play(w: Walker, clip: THREE.AnimationClip, time = 0, once = true): THREE.AnimationAction {
  const action = w.mixer.clipAction(clip);
  if (once) {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
  action.reset().play();
  action.time = time;
  return action;
}

/** Runs `frames` frames: the mixer, then `move` (the group), then the feet held. */
function run(w: Walker, frames: number, move: (frame: number) => void, out: Frame[], pinNew: (frame: number) => boolean = () => true): void {
  const feet = walkerFeet(w.person)!;
  for (let i = 0; i < frames; i++) {
    restoreLegs(feet);
    w.mixer.update(DT);
    move(i);
    lockFeet(w.group, w.person, feet, 0, DT, pinNew(i) ? 'new' : 'keep');
    record(w, out);
  }
}

/** The walk's own ground speed at its clip's pace (m/s). */
const walkSpeed = (body: PersonBody) => body.walkClipSpeed;

describe.each(['female', 'male'] as const)('the %s step clips (#1204)', (name) => {
  const body = () => model.bodies.find((candidate) => candidate.name === name)!;
  const motions = () => stepMotions(THREE, body())!;

  it('are in the clips file and meet the walk where STEP_JOINS says', () => {
    const steps: StepMotions | null = motions();
    expect(steps).not.toBeNull();
    expect(steps!.joins).toEqual(STEP_JOINS[name]);
    // A quarter turn each way.
    expect(Math.abs(wholeTurn(steps!.turnLeft))).toBeGreaterThan(1.4);
    expect(Math.abs(wholeTurn(steps!.turnRight))).toBeGreaterThan(1.4);
    expect(Math.sign(wholeTurn(steps!.turnLeft))).toBe(-Math.sign(wholeTurn(steps!.turnRight)));
  });

  it('the walk, for comparison: at its own pace, the feet left alone', () => {
    const w = walker(body());
    const walk = play(w, findClip(body(), PEOPLE_CLIPS.walk)!, 0, false);
    walk.timeScale = 0.8;
    const frames: Frame[] = [];
    for (let i = 0; i < 240; i++) {
      w.mixer.update(DT);
      w.group.position.z += walkSpeed(body()) * 0.8 * DT;
      record(w, frames);
    }
    expect(slide(frames, `${name} walk`)).toBeLessThan(0.06);
  });

  it('sets off from standing into the walk with the feet held', () => {
    const w = walker(body());
    const steps = motions();
    const walk = findClip(body(), PEOPLE_CLIPS.walk)!;
    const idle = play(w, findClip(body(), PEOPLE_CLIPS.idle)!, 0, false);
    const frames: Frame[] = [];
    run(w, 10, () => {}, frames);
    const start = play(w, steps.start.clip);
    idle.crossFadeTo(start, 0.2, false);
    let previous = 0;
    const startFrames = Math.round(steps.start.clip.duration * FPS);
    let walking: THREE.AnimationAction | null = null;
    run(
      w,
      startFrames + 90,
      (i) => {
        if (i < startFrames) {
          follow(w, steps.start, previous, start.time);
          previous = start.time;
          if (!walking && start.time >= steps.start.clip.duration - STEP_FADE) {
            walking = play(w, walk, (steps.joins.startWalkAt - STEP_FADE + walk.duration) % walk.duration, false);
            start.crossFadeTo(walking, STEP_FADE, false);
          }
        } else {
          const ahead = walkSpeed(body()) * DT;
          w.group.position.z += ahead;
        }
      },
      frames,
      (i) => i < startFrames
    );
    const travelled = w.group.position.z;
    expect(travelled).toBeGreaterThan(0.5);
    expect.soft(slide(frames, `${name} start`)).toBeLessThan(0.03);
  });

  it('stops from the walk with the feet held, its steps a fifth longer or shorter', () => {
    for (const stride of [0.8, 1, 1.2]) {
      const w = walker(body());
      const steps = motions();
      const walk = play(w, findClip(body(), PEOPLE_CLIPS.walk)!, (steps.joins.stopWalkAt + 0.6) % 1.2, false);
      const frames: Frame[] = [];
      let stop: THREE.AnimationAction | null = null;
      let previous = steps.joins.stopFrom;
      let lastWalk = walk.time;
      const total = 60 + Math.round(steps.stop.clip.duration * FPS);
      run(
        w,
        total,
        () => {
          if (!stop) {
            w.group.position.z += walkSpeed(body()) * DT * stride;
            const crossed = lastWalk < steps.joins.stopWalkAt && walk.time >= steps.joins.stopWalkAt;
            lastWalk = walk.time;
            if (crossed) {
              stop = play(w, steps.stop.clip, steps.joins.stopFrom);
              walk.crossFadeTo(stop, STEP_FADE, false);
              previous = stop.time;
            }
          } else {
            follow(w, steps.stop, previous, stop.time, stride);
            previous = stop.time;
          }
        },
        frames,
        () => stride !== 1 || stop !== null
      );
      expect(stop).not.toBeNull();
      expect.soft(slide(frames.slice(30), `${name} stop, strides ×${stride}`), `stride ${stride}`).toBeLessThan(0.03);
    }
  });

  it('turns a quarter, or as little as a half of one and as much as one and a half, with the feet held', () => {
    for (const [clip, turnScale] of [
      ['turnLeft', 1],
      ['turnRight', 1],
      ['turnLeft', 0.55],
      ['turnRight', 1.45],
    ] as const) {
      const w = walker(body());
      const steps = motions();
      const motion = steps[clip];
      const idle = play(w, findClip(body(), PEOPLE_CLIPS.idle)!, 0, false);
      const turn = play(w, motion.clip);
      turn.timeScale = TURN_PACE;
      idle.crossFadeTo(turn, 0.2, false);
      const frames: Frame[] = [];
      let previous = 0;
      const turnFrames = Math.round((motion.clip.duration / TURN_PACE) * FPS);
      run(
        w,
        turnFrames + 20,
        () => {
          // Its steps scaled down with a smaller turn, as the walkers do.
          follow(w, motion, previous, turn.time, Math.min(1, turnScale), turnScale);
          previous = turn.time;
        },
        frames
      );
      expect(w.group.rotation.y).toBeCloseTo(wholeTurn(motion) * turnScale, 2);
      expect.soft(slide(frames, `${name} ${clip} ×${turnScale}`), `${clip} ×${turnScale}`).toBeLessThan(0.03);
      releaseFeet(walkerFeet(w.person)!);
    }
  });
});

