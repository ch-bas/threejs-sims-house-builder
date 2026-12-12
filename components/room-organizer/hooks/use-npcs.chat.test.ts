import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { type PlayerBody, createNpcBody } from '../lib/npc-bodies';
import { MAX_PATH_POINTS, type NpcNav, buildNpcNav } from '../lib/npc-path';
import { type NpcExtraClip, type NpcState, stepNpcs } from './use-npcs';

// Chats (#1195), greetings and faces (#1196) on rigged walkers standing about.
const FRAME = 1 / 30;

function makeNav(): NpcNav {
  const nav = buildNpcNav({ items: [], interiorWalls: [], keepOut: [], roomWidth: 8, roomDepth: 8 });
  if (!nav) throw new Error('no nav');
  return nav;
}
const OPEN = makeNav();

/** A rigged walker standing at (x, z) for `pause` seconds, with every everyday clip (empty ones). */
function standing(id: number, x: number, z: number, pause = 6): NpcState {
  const group = new THREE.Group();
  const mixer = new THREE.AnimationMixer(group);
  const action = (name: string, once = false) => {
    const made = mixer.clipAction(new THREE.AnimationClip(name, name === 'wave' ? 2 : 1, []));
    if (once) {
      made.setLoop(THREE.LoopOnce, 1);
      made.clampWhenFinished = true;
    }
    return made;
  };
  const idle = action('idle');
  idle.play();
  const names: NpcExtraClip[] = ['idleLook', 'talk', 'listen', 'phoneTalk', 'phoneText', 'work', 'sitTable', 'sitPhone', 'stroll'];
  const extra: Partial<Record<NpcExtraClip, THREE.AnimationAction>> = Object.fromEntries(names.map((name) => [name, action(name)]));
  extra.yawn = action('yawn', true);
  extra.wave = action('wave', true);
  group.position.set(x, 0, z);
  return {
    group,
    position: { x, z },
    speed: 1,
    scale: 1,
    mode: 'pause',
    phase: 0,
    pause,
    repaintSettle: 0,
    seat: null,
    target: { x: 0, z: 0 },
    lift: 0,
    rig: null,
    anim: { mixer, walk: action('walk'), stand: [idle], current: idle, extra },
    path: new Float32Array(MAX_PATH_POINTS * 2),
    pathLength: 0,
    pathIndex: 0,
    destination: -1,
    goal: { x: 0, z: 0 },
    arrivalHeading: Number.NaN,
    standHeading: Number.NaN,
    stuck: 0,
    body: createNpcBody(x, z, 0, 0),
    needs: { hunger: 1, energy: 1, fun: 1, hygiene: 1 },
    seeking: null,
    using: null,
    asleep: false,
    id,
  };
}

const clipOf = (npc: NpcState) => npc.anim!.current.getClip().name;

describe('walkers chat (#1195)', () => {
  it('two standing near each other face each other, one talks while the other listens, in turns', () => {
    const a = standing(1, 0, 0);
    const b = standing(2, 1.2, 0);
    const npcs = [a, b];
    stepNpcs(npcs, FRAME, OPEN, 0, () => 0);
    expect(a.chat).toBeTruthy();
    expect(b.chat).toBe(a.chat);
    expect(a.standHeading).toBeCloseTo(Math.PI / 2);
    expect(b.standHeading).toBeCloseTo(-Math.PI / 2);
    const roles = () => [clipOf(a), clipOf(b)].sort().join();
    expect(roles()).toBe('listen,talk');
    // Turns pass from one to the other; both stay until it is over.
    const speakers: string[] = [];
    for (let i = 0; i < 30 * 40 && a.chat; i++) {
      stepNpcs(npcs, FRAME, OPEN, 0, () => 0.5);
      if (a.chat) {
        expect(roles()).toBe('listen,talk');
        const now = clipOf(a) === 'talk' ? 'a' : 'b';
        if (speakers.at(-1) !== now) speakers.push(now);
      }
    }
    expect(speakers.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < speakers.length; i++) expect(speakers[i]).not.toBe(speakers[i - 1]);
    // Over: back to standing, a moment before setting off, no chat left.
    expect(a.chat ?? null).toBeNull();
    expect(b.chat ?? null).toBeNull();
    expect(clipOf(a)).toBe('idle');
    expect(Number.isFinite(a.pause)).toBe(true);
  });

  it('moves the speaker\'s mouth, not the listener\'s', () => {
    const a = standing(1, 0, 0);
    const b = standing(2, 1.2, 0);
    const bones = (npc: NpcState) => {
      const jaw = new THREE.Object3D();
      jaw.name = 'Bip01_MJaw';
      npc.group.add(jaw);
      return jaw;
    };
    const jawA = bones(a);
    const jawB = bones(b);
    // Faces made the way createNpc makes them.
    return import('../three/person-face').then(({ createPersonFace }) => {
      a.anim!.face = createPersonFace(THREE, a.group);
      b.anim!.face = createPersonFace(THREE, b.group);
      const npcs = [a, b];
      stepNpcs(npcs, FRAME, OPEN, 0, () => 0);
      let openA = 0;
      let openB = 0;
      let listenerOpen = 0;
      for (let i = 0; i < 300; i++) {
        stepNpcs(npcs, FRAME, OPEN, 0, () => 0.5);
        const speakerIsA = clipOf(a) === 'talk';
        const angle = (jaw: THREE.Object3D) => 2 * Math.acos(Math.min(1, Math.abs(jaw.quaternion.w)));
        if (speakerIsA) {
          openA = Math.max(openA, angle(jawA));
          if (angle(jawB) > 0.02) listenerOpen += 1;
        } else {
          openB = Math.max(openB, angle(jawB));
          if (angle(jawA) > 0.02) listenerOpen += 1;
        }
      }
      expect(Math.max(openA, openB)).toBeGreaterThan(0.05);
      // The one who just stopped talking closes within a few frames.
      expect(listenerOpen).toBeLessThan(6);
    });
  });

  it('nobody chats from across the room, nor while using something', () => {
    const far = [standing(1, 0, 0), standing(2, 3, 0)];
    stepNpcs(far, FRAME, OPEN, 0, () => 0);
    expect(far[0]!.chat ?? null).toBeNull();
    const busy = [standing(1, 0, 0), standing(2, 1.2, 0)];
    busy[1]!.using = 'hunger';
    stepNpcs(busy, FRAME, OPEN, 0, () => 0);
    expect(busy[0]!.chat ?? null).toBeNull();
  });

  it('a chat whose other walker has gone ends at once', () => {
    const a = standing(1, 0, 0);
    const b = standing(2, 1.2, 0);
    stepNpcs([a, b], FRAME, OPEN, 0, () => 0);
    expect(a.chat).toBeTruthy();
    // b is parked (not stepped any more).
    stepNpcs([a], FRAME, OPEN, 0, () => 0.5);
    expect(a.chat ?? null).toBeNull();
    expect(Number.isFinite(a.pause)).toBe(true);
  });
});

describe('walkers greet the player (#1194)', () => {
  const player = (x: number, z: number): PlayerBody => ({ present: true, x, z, y: 0, floorIndex: 0, seatX: Number.NaN, seatZ: Number.NaN, bedId: null });

  it('turn and wave once when the player walks up, then not again for a while', () => {
    const npc = standing(1, 0, 0, 2);
    npc.chatTried = true;
    stepNpcs([npc], FRAME, OPEN, 0, () => 0.5, undefined, player(0, 2));
    expect(clipOf(npc)).toBe('wave');
    expect(npc.standHeading).toBeCloseTo(0);
    expect(npc.pause).toBeGreaterThanOrEqual(2);
    expect(npc.face?.smileLeft).toBeGreaterThan(0);
    npc.anim!.current = npc.anim!.stand[0]!;
    stepNpcs([npc], FRAME, OPEN, 0, () => 0.5, undefined, player(0, 2));
    expect(clipOf(npc)).toBe('idle');
  });

  it('nobody waves at a player far off, or while busy', () => {
    const far = standing(1, 0, 0);
    far.chatTried = true;
    stepNpcs([far], FRAME, OPEN, 0, () => 0.5, undefined, player(0, 5));
    expect(clipOf(far)).toBe('idle');
    const busy = standing(2, 0, 0);
    busy.chatTried = true;
    busy.using = 'fun';
    stepNpcs([busy], FRAME, OPEN, 0, () => 0.5, undefined, player(0, 2));
    expect(clipOf(busy)).toBe('idle');
  });
});
