import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../../lib/__testfixtures__/people-glb';
import { FURNITURE_CATALOG } from '../../lib/constants';
import { PERSON_BODY_NAMES, personBodyOf, personSeed } from '../../lib/person-look';
import { personSeatPose, seatPlaces, type PersonSeatPose } from '../../lib/person-seat';
import { sitLift } from '../../lib/seat-surface';
import { disposeObject } from '../builder-utils';
import { createFurnitureModel } from '../furniture-builders';
import { type PeopleModel, addSkeletonClips, preparePeopleModel, releasePeopleGeometry, setPeopleModelForTests } from '../people-model';
import { buildPerson, personPoseClip, placedPose } from './builders-people';
import type { FurnitureItem } from '../../lib/types';

/** All three files, as the app ends up with them: eight bodies and every clip. */
async function loadAll(): Promise<PeopleModel> {
  const first = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  const firstModel = preparePeopleModel(THREE, first.scenes, first.animations, cloneSkinned);
  const more = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-more.glb'), '');
  const clips = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-clips.glb'), '');
  return addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, firstModel), clips.animations);
}

const adult = { id: 'p1', type: 'person', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75, color: '#8FA3BF', icon: '', position: { x: 0, z: 0 } } as FurnitureItem;

/** Which body a built person draws: the one whose shared geometry its skinned meshes use. */
function bodyDrawn(model: PeopleModel, group: THREE.Object3D): string | undefined {
  const used = new Set<string>();
  group.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) used.add((node as THREE.SkinnedMesh).geometry.uuid);
  });
  return model.bodies.find((body) => {
    let match = false;
    body.scene.traverse((node) => {
      if ((node as THREE.SkinnedMesh).isSkinnedMesh && used.has((node as THREE.SkinnedMesh).geometry.uuid)) match = true;
    });
    return match;
  })?.name;
}

let all: PeopleModel;
beforeAll(async () => {
  all = await loadAll();
});

afterEach(() => {
  setPeopleModelForTests(null);
  releasePeopleGeometry();
});

describe('a placed person’s body (#1201)', () => {
  it('draws the chosen body, each of the eight', () => {
    setPeopleModelForTests(all);
    for (const body of PERSON_BODY_NAMES) {
      const group = buildPerson({ THREE, item: { ...adult, personBody: body }, hasCollision: false, baseColor: adult.color, opacity: 1 });
      expect(bodyDrawn(all, group)).toBe(body);
      disposeObject(group);
    }
  });

  it('without a choice, draws the body its id gives, as before', () => {
    setPeopleModelForTests(all);
    for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) {
      const group = buildPerson({ THREE, item: { ...adult, id }, hasCollision: false, baseColor: adult.color, opacity: 1 });
      expect(bodyDrawn(all, group)).toBe(personBodyOf({ id }));
      disposeObject(group);
    }
  });
});

describe('a placed person’s pose (#1202)', () => {
  /** The right hand's height above the feet, as built. */
  const handHeight = (item: FurnitureItem) => {
    const group = buildPerson({ THREE, item, hasCollision: false, baseColor: adult.color, opacity: 1 });
    group.updateMatrixWorld(true);
    let y = 0;
    group.traverse((node) => {
      if (/^Bip01_R_Hand$/.test(node.name)) y = node.getWorldPosition(new THREE.Vector3()).y;
    });
    disposeObject(group);
    return y;
  };

  it('holds each chosen pose; the wave with the hand up by the head', () => {
    setPeopleModelForTests(all);
    const body = { ...adult, personBody: 'male' as const };
    const standing = handHeight({ ...body, personPose: 'standing' });
    expect(standing).toBeGreaterThan(0.6);
    expect(standing).toBeLessThan(1.0);
    expect(handHeight({ ...body, personPose: 'waving' })).toBeGreaterThan(1.4);
    expect(handHeight({ ...body, personPose: 'phone' })).toBeGreaterThan(standing + 0.1);
  });

  it('keeps the pose its id gave without a choice', () => {
    setPeopleModelForTests(all);
    for (const id of ['p1', 'p2', 'p3']) {
      expect(personPoseClip({ id })).toEqual(placedPose(personSeed(id)));
    }
    expect(personPoseClip({ id: 'p1', personPose: 'waving' }).clip).toBe('wave');
  });
});

describe('a placed person sitting (#1216)', () => {
  /** The pelvis and the lowest toe, in the person's group (the hips' place on the seat, facing +z). */
  const seatedJoints = (item: FurnitureItem, seat: PersonSeatPose) => {
    const group = buildPerson({ THREE, item, hasCollision: false, baseColor: adult.color, opacity: 1, seat });
    group.updateMatrixWorld(true);
    const at = (pattern: RegExp) => {
      const found: THREE.Vector3[] = [];
      group.traverse((node) => {
        if (pattern.test(node.name)) found.push(node.getWorldPosition(new THREE.Vector3()));
      });
      return found;
    };
    const pelvis = at(/^Bip01_Pelvis$/)[0]!;
    const toes = at(/^Bip01_[LR]_Toe0$/);
    const hand = at(/^Bip01_R_Hand$/)[0]!;
    disposeObject(group);
    return { pelvis, toe: Math.min(...toes.map((toe) => toe.y)), hand };
  };
  const chairSeat: PersonSeatPose = { seatHeight: 0.495, sink: 0, atTop: false, pose: 'sitting' };

  it('lands the hips on the place at the seat’s height, the feet on the floor, every body', () => {
    setPeopleModelForTests(all);
    for (const body of PERSON_BODY_NAMES) {
      const { pelvis, toe } = seatedJoints({ ...adult, personBody: body }, chairSeat);
      expect(Math.hypot(pelvis.x, pelvis.z)).toBeLessThan(0.06);
      expect(pelvis.y).toBeGreaterThan(chairSeat.seatHeight);
      expect(pelvis.y).toBeLessThan(chairSeat.seatHeight + 0.2);
      expect(toe).toBeLessThan(0.08);
      expect(toe).toBeGreaterThan(-0.03);
    }
  });

  it('sinks into a sofa’s cushions and lifts with a higher seat, as a walker does', () => {
    setPeopleModelForTests(all);
    const hard = seatedJoints(adult, chairSeat).pelvis.y;
    expect(seatedJoints(adult, { ...chairSeat, sink: 0.07 }).pelvis.y).toBeCloseTo(hard - 0.07, 3);
    expect(seatedJoints(adult, { ...chairSeat, seatHeight: 0.6 }).pelvis.y).toBeCloseTo(hard + 0.105, 3);
    expect(sitLift(2, 0, 0.45)).toBe(0.2);
    expect(sitLift(0, 0, 0.45)).toBe(-0.05);
  });

  it('on a sofa, an armchair and a loveseat the thighs rest on the seat, not in it, feet on the floor, every body', () => {
    setPeopleModelForTests(all);
    const ray = new THREE.Raycaster();
    for (const type of ['sofa', 'armchair', 'loveseat']) {
      const entry = FURNITURE_CATALOG.find((candidate) => candidate.type === type)!;
      const seat = { ...entry, id: 's', position: { x: 0, z: 0 }, rotation: 0 } as FurnitureItem;
      const model = createFurnitureModel(THREE, seat, false, 3);
      model.updateMatrixWorld(true);
      const place = seatPlaces(seat)[0]!;
      for (const body of PERSON_BODY_NAMES) {
        const person = { ...adult, position: { x: place.x, z: place.z }, rotation: place.rotation, sitsOn: 's', seatPlace: place.index, personBody: body } as FurnitureItem;
        const group = buildPerson({ THREE, item: person, hasCollision: false, baseColor: adult.color, opacity: 1, seat: personSeatPose(person, [seat, person])! });
        group.position.set(place.x, 0, place.z);
        group.updateMatrixWorld(true);
        const joint = (name: string) => {
          let found: THREE.Vector3 | null = null;
          group.traverse((node) => {
            if (node.name === name) found = node.getWorldPosition(new THREE.Vector3());
          });
          return found! as THREE.Vector3;
        };
        for (const side of ['L', 'R']) {
          const hip = joint(`Bip01_${side}_Thigh`);
          const knee = joint(`Bip01_${side}_Calf`);
          for (const t of [0.25, 0.5, 0.75]) {
            const along = hip.clone().lerp(knee, t);
            ray.set(new THREE.Vector3(along.x, 2, along.z), new THREE.Vector3(0, -1, 0));
            const top = ray.intersectObject(model, true)[0]!.point.y;
            // The thigh's bone clear above the seat's top: the thigh is on it, sunk in less than half.
            expect(top, `${type} ${body} ${side} ${t}`).toBeLessThan(along.y - 0.005);
          }
          // The back against the backrest: the hips at the place.
          expect(Math.abs(joint('Bip01_Pelvis').z - place.z)).toBeLessThan(0.06);
        }
        const toes = ['L', 'R'].map((side) => joint(`Bip01_${side}_Toe0`).y);
        expect(Math.min(...toes)).toBeLessThan(0.05);
        expect(Math.min(...toes)).toBeGreaterThan(-0.03);
        disposeObject(group);
      }
      disposeObject(model);
    }
  });

  it('texting raises the hands; at a table the arms rest on it', () => {
    setPeopleModelForTests(all);
    const idle = seatedJoints(adult, chairSeat).hand;
    expect(seatedJoints(adult, { ...chairSeat, pose: 'texting' }).hand.y).toBeGreaterThan(idle.y + 0.05);
    expect(seatedJoints(adult, { ...chairSeat, atTop: true }).hand.z).toBeGreaterThan(idle.z);
  });

  it('stands until the sitting clip is there', () => {
    setPeopleModelForTests(null);
    const group = buildPerson({ THREE, item: adult, hasCollision: false, baseColor: adult.color, opacity: 1, seat: chairSeat });
    expect(group.children.length).toBeGreaterThan(0);
    disposeObject(group);
  });
});
