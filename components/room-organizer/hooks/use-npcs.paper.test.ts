import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { buildNpcNav, seatGround } from '../lib/npc-path';
import { findNpcSeats } from '../lib/npc-seats';
import { PAPER_HEIGHT, PAPER_WIDTH } from '../lib/paper-hold';
import { SEATED_PHONE_CHANCE, SEATED_READ_CHANCE } from '../lib/walker-activity';
import { disposeObject } from '../three/builder-utils';
import { type PeopleModel, addSkeletonClips, preparePeopleModel } from '../three/people-model';
import { createWalkerProps, holdNewspaper } from '../three/walker-props';
import { type NpcState, createNpc, planSeat, stepNpcs } from './use-npcs';
import type { FurnitureItem } from '../lib/types';

// #1205: the newspaper on the sofa, in the hands, freed with the walker.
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

const sofa: FurnitureItem = { id: 's', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, height: 0.8, color: '#000', icon: '', position: { x: 0, z: -1 }, rotation: 0, sofaShape: 'standard' };
const nav = buildNpcNav({ items: [sofa], interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
const seats = new Map(findNpcSeats([sofa], seatGround(nav)).map((seat) => [seat.key, seat]));

/** The nearest the paper comes to the legs (the skinned mesh in front of the hips, below them): m. */
function legClearance(npc: NpcState): number {
  npc.group.updateMatrixWorld(true);
  const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
  const pelvis = npc.group.worldToLocal(person.getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3()));
  const inverse = npc.paper!.matrix.clone().invert();
  let best = Infinity;
  const v = new THREE.Vector3();
  person.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const count = mesh.geometry.attributes.position!.count;
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, v);
      mesh.localToWorld(v);
      npc.group.worldToLocal(v);
      if (v.y > pelvis.y + 0.05 || v.z < pelvis.z + 0.05) continue;
      v.applyMatrix4(inverse);
      const dx = Math.max(0, Math.abs(v.x) - PAPER_WIDTH / 2);
      const dy = Math.max(0, Math.abs(v.y) - PAPER_HEIGHT / 2);
      best = Math.min(best, Math.hypot(dx, dy, v.z));
    }
  });
  return best;
}

function world(object: THREE.Object3D): THREE.Vector3 {
  return object.getWorldPosition(new THREE.Vector3());
}

describe('reading the newspaper on the sofa (#1205)', () => {
  it('sits with the paper in the hands, puts it away getting up, and frees it with the walker', () => {
    const props = createWalkerProps(THREE);
    for (const seed of [0, 1]) {
      // Both skeletons.
      const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, seed, model, [], null, null, null, props);
      const paper = npc.paper!;
      expect(paper.visible).toBe(false);
      expect(planSeat(npc, nav, seats, () => 0.5)).toBe(true);
      npc.seeking = 'fun';
      // The seated draw lands on the newspaper.
      const reading = () => SEATED_PHONE_CHANCE + SEATED_READ_CHANCE / 2;
      for (let t = 0; t < 20 && npc.mode !== 'seated'; t += FRAME) {
        stepNpcs([npc], FRAME, nav, 0, reading, seats);
        expect(paper.visible).toBe(false);
      }
      expect(npc.mode).toBe('seated');
      for (let t = 0; t < 1; t += FRAME) stepNpcs([npc], FRAME, nav, 0, reading, seats);
      expect(npc.anim!.current).toBe(npc.anim!.extra!.sitRead);
      expect(paper.visible).toBe(true);
      // Its lower edge in the fingers: the paper's centre a hand's breadth or so from each hand, above the seat.
      npc.group.updateMatrixWorld(true);
      const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
      const hands = ['Bip01_L_Finger21', 'Bip01_R_Finger21'].map((name) => world(person.getObjectByName(name)!));
      const centre = world(paper);
      for (const hand of hands) expect(centre.distanceTo(hand)).toBeLessThan(0.3);
      expect(centre.y).toBeGreaterThan(seats.get(npc.seat!.key)!.seatHeight + 0.1);
      // Up it gets: the paper goes at once.
      npc.pause = 0;
      stepNpcs([npc], FRAME, nav, 0, reading, seats);
      expect(npc.mode).toBe('standUp');
      expect(paper.visible).toBe(false);
      // Freed with the walker: its own material, not the shared shape.
      const material = vi.spyOn(paper.material as THREE.Material, 'dispose');
      const shape = vi.spyOn(props.geometry, 'dispose');
      disposeObject(npc.group);
      expect(material).toHaveBeenCalled();
      expect(shape).not.toHaveBeenCalled();
    }
    props.dispose();
  });
});

describe('the paper held up to read (#1205 review)', () => {
  const arm: FurnitureItem = { id: 'a', type: 'armchair', name: 'Armchair', width: 0.9, depth: 0.9, height: 0.85, color: '#000', icon: '', position: { x: 0, z: -1 }, rotation: 0 };

  it('clear of the legs by 10 cm or more, all eight bodies, on the sofa and in the armchair', () => {
    const props = createWalkerProps(THREE);
    for (const seat of [sofa, arm]) {
      const ground = buildNpcNav({ items: [seat], interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
      const places = new Map(findNpcSeats([seat], seatGround(ground)).map((one) => [one.key, one]));
      for (let seed = 0; seed < 8; seed++) {
        const npc: NpcState = createNpc(THREE, new THREE.Scene(), ground, 0, 0, seed, model, [], null, null, null, props);
        expect(planSeat(npc, ground, places, () => 0.5)).toBe(true);
        npc.seeking = 'fun';
        const reading = () => SEATED_PHONE_CHANCE + SEATED_READ_CHANCE / 2;
        for (let t = 0; t < 20 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, ground, 0, reading, places);
        let nearest = Infinity;
        // Through the clip, a look every quarter second.
        for (let t = 0; t < 6; t += 0.25) {
          for (let k = 0; k < 7; k++) stepNpcs([npc], FRAME, ground, 0, reading, places);
          expect(npc.paper!.visible).toBe(true);
          nearest = Math.min(nearest, legClearance(npc));
        }
        expect(nearest, `${seat.type} ${npc.anim!.bodyName}`).toBeGreaterThanOrEqual(0.1);
      }
    }
    props.dispose();
  }, 60_000);

  it('reads only the bones it needs, not the whole skeleton', () => {
    const props = createWalkerProps(THREE);
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, model, [], null, null, null, props);
    const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
    const toe = person.getObjectByName('Bip01_L_Toe0')!;
    toe.matrixWorld.makeScale(7, 7, 7);
    holdNewspaper(npc.paper!, npc.group, npc.anim!.reading!);
    expect(toe.matrixWorld.elements[0]).toBe(7);
    props.dispose();
  });
});
