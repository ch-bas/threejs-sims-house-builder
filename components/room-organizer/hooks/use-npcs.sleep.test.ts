import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { buildNpcNav, seatGround } from '../lib/npc-path';
import { findNpcSeats } from '../lib/npc-seats';
import { type PeopleModel, addSkeletonClips, preparePeopleModel } from '../three/people-model';
import { type NpcState, createNpc, planSeat, stepNpcs } from './use-npcs';
import type { FurnitureItem } from '../lib/types';

// #1206 review: no lying clip, so a sleeper sitting on the bed nods off.
const FRAME = 1 / 30;
let model: PeopleModel;

beforeAll(async () => {
  const parse = (file: 'people-rb.glb' | 'people-rb-more.glb' | 'people-rb-clips.glb') => new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
  const one = await parse('people-rb.glb');
  const first = preparePeopleModel(THREE, one.scenes, one.animations, cloneSkinned);
  const more = await parse('people-rb-more.glb');
  const clips = await parse('people-rb-clips.glb');
  model = addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, first), clips.animations);
});

const bed: FurnitureItem = { id: 'bed', type: 'bed', name: 'Bed', width: 1.6, depth: 2.0, height: 0.6, color: '#fff', icon: '', position: { x: 0, z: -1.5 }, rotation: 0 };
const nav = buildNpcNav({ items: [bed], interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
const seats = new Map(findNpcSeats([bed], seatGround(nav)).map((seat) => [seat.key, seat]));

describe('a sleeper on the bed (#1206 review)', () => {
  it('nods off asleep, the head forward and to the side, and lifts it on waking, every body', () => {
    for (let seed = 0; seed < 8; seed++) {
      // Two of the same walker in step, one of them asleep: the clip moves both heads alike.
      const pair = [0, 1].map(() => {
        const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, seed, model, [], null);
        npc.position.x = 0;
        npc.position.z = 0.5;
        npc.group.position.set(0, 0, 0.5);
        expect(planSeat(npc, nav, seats, () => 0.5)).toBe(true);
        return npc;
      });
      const step = (seconds: number, hour = Number.NaN) => {
        for (let t = 0; t < seconds; t += FRAME) for (const npc of pair) stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats, null, [], hour);
      };
      for (let t = 0; t < 30 && pair.some((npc) => npc.mode !== 'seated'); t += FRAME) step(FRAME);
      for (const npc of pair) {
        expect(npc.mode).toBe('seated');
        npc.pause = 1e6;
      }
      // In step: the same clip at the same time (they sat down a few frames apart).
      step(1);
      expect(pair[1]!.anim!.current!.getClip()).toBe(pair[0]!.anim!.current!.getClip());
      pair[1]!.anim!.current!.time = pair[0]!.anim!.current!.time;
      step(FRAME);
      const head = (npc: NpcState) => (npc.anim!.mixer.getRoot() as THREE.Object3D).getObjectByName('Bip01_Head')!.getWorldQuaternion(new THREE.Quaternion());
      const apart = () => head(pair[0]!).angleTo(head(pair[1]!));
      const alike = apart();
      expect(alike).toBeLessThan(0.01);
      // Two in the morning: one sleeps on, one is awake.
      pair[0]!.asleep = true;
      step(6, 2);
      expect(pair.map((npc) => npc.mode)).toEqual(['seated', 'seated']);
      expect(apart(), `seed ${seed}`).toBeGreaterThan(alike + 0.3);
      // The head forward: the top of the sleeper's (20 cm up the waker's head, in the head's frame) ahead of the waker's, and lower.
      const headOf = (npc: NpcState) => (npc.anim!.mixer.getRoot() as THREE.Object3D).getObjectByName('Bip01_Head')!;
      const top = headOf(pair[1]!).worldToLocal(headOf(pair[1]!).getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.2, 0)));
      const crown = (npc: NpcState) => npc.group.worldToLocal(headOf(npc).localToWorld(top.clone()));
      const [asleep, awakeTop] = [crown(pair[0]!), crown(pair[1]!)];
      expect(asleep.z - awakeTop.z, `seed ${seed}`).toBeGreaterThan(0.05);
      expect(awakeTop.y - asleep.y, `seed ${seed}`).toBeGreaterThan(0.01);
      // Awake again, it lifts the head: the pose is the clip's again.
      pair[0]!.asleep = false;
      step(6, 2);
      expect(apart(), `seed ${seed}`).toBeLessThan(alike + 0.03);
    }
  });
});
