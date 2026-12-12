import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../../lib/__testfixtures__/people-glb';
import { PERSON_BODY_NAMES, personBodyOf } from '../../lib/person-look';
import { disposeObject } from '../builder-utils';
import { type PeopleModel, addSkeletonClips, preparePeopleModel, releasePeopleGeometry, setPeopleModelForTests } from '../people-model';
import { buildPerson } from './builders-people';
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
