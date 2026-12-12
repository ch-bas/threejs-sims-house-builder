import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { PERSON_MEASURES } from '../lib/person-measures';
import { disposeObject } from './builder-utils';
import { buildPerson } from './builders/builders-people';
import {
  PEOPLE_CLIPS,
  type PeopleModel,
  type PersonBody,
  clonePerson,
  findClip,
  hashSeed,
  pickBody,
  preparePeopleModel,
  releasePeopleGeometry,
  setPeopleModelForTests,
} from './people-model';
import type { FurnitureItem } from '../lib/types';

async function loadAsset(): Promise<PeopleModel> {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  return preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
}

const skinnedMeshes = (root: THREE.Object3D) => {
  const found: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node as THREE.SkinnedMesh);
  });
  return found;
};

const adult = {
  id: 'p1',
  type: 'person',
  name: 'Adult',
  width: 0.5,
  depth: 0.3,
  height: 1.6,
  color: '#8FA3BF',
  position: { x: 0, z: 0 },
} as FurnitureItem;

/** A body scaled to 1.75 m and posed at `time` in `clip`, its world vertices and named bones current. */
function posed(body: PersonBody, clip: string, time: number) {
  const person = clonePerson(body);
  person.scale.setScalar(1.75 / body.height);
  const mixer = new THREE.AnimationMixer(person);
  const action = mixer.clipAction(findClip(body, clip)!);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  mixer.setTime(time);
  person.updateMatrixWorld(true);
  const vertices: THREE.Vector3[] = [];
  for (const mesh of skinnedMeshes(person)) {
    mesh.skeleton.update();
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) vertices.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  }
  const pelvis = person.getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3());
  return { person, vertices, pelvis };
}

afterEach(() => {
  setPeopleModelForTests(null);
  releasePeopleGeometry();
});

describe('people-rb.glb', () => {
  it('ships a woman and a man, each with every clip the app plays', async () => {
    const people = await loadAsset();
    expect(people.bodies.map((body) => body.name)).toEqual(['female', 'male']);
    for (const body of people.bodies) {
      expect(skinnedMeshes(body.scene).length).toBeGreaterThan(0);
      for (const name of Object.values(PEOPLE_CLIPS)) expect(findClip(body, name), `${body.name} ${name}`).not.toBeNull();
      expect(body.height).toBeGreaterThan(1.6);
      expect(body.height).toBeLessThan(1.9);
    }
  });

  it('carries no face shapes', async () => {
    const people = await loadAsset();
    for (const body of people.bodies) {
      for (const mesh of skinnedMeshes(body.scene)) expect(mesh.geometry.morphAttributes.position).toBeUndefined();
    }
  });

  /** The bodies' bones named as GLTFLoader would had `suffixed` loaded second: its own get `_1`, the other's lose it. */
  async function loadWithSuffixOn(suffixed: string): Promise<PeopleModel> {
    const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
    const prepared = preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
    for (const body of prepared.bodies) {
      const add = body.name === suffixed;
      const bones = new Set<string>();
      body.scene.traverse((node) => {
        if (node === body.scene || !node.name.startsWith('Bip01')) return;
        bones.add(node.name);
        if (add) node.name = `${node.name}_1`;
      });
      for (const clip of body.animations) {
        for (const track of clip.tracks) {
          const dot = track.name.lastIndexOf('.');
          if (add && bones.has(track.name.slice(0, dot))) track.name = `${track.name.slice(0, dot)}_1${track.name.slice(dot)}`;
        }
        clip.name = `${body.name}/${clip.name}`;
      }
    }
    // The suffixed body first in the file's scene list, the other after it.
    const scenes = [...prepared.bodies].sort((a, b) => Number(b.name === suffixed) - Number(a.name === suffixed)).map((body) => body.scene as THREE.Group);
    return preparePeopleModel(THREE, scenes, prepared.bodies.flatMap((body) => body.animations), cloneSkinned);
  }

  it('gives both rigs the same bone names, and the clips find them, whichever body loaded first', async () => {
    for (const people of [await loadAsset(), await loadWithSuffixOn('female'), await loadWithSuffixOn('male')])
    for (const body of people.bodies) {
      const names = new Set<string>();
      body.scene.traverse((node) => names.add(node.name));
      expect(names.has('Bip01_Pelvis'), body.name).toBe(true);
      expect([...names].some((name) => /^Bip01.*_\d+$/.test(name)), body.name).toBe(false);
      for (const clip of body.animations) {
        for (const track of clip.tracks) expect(names.has(track.name.slice(0, track.name.lastIndexOf('.'))), track.name).toBe(true);
      }
    }
  });
});

describe('people', () => {
  it('alternate the woman and the man', async () => {
    const people = await loadAsset();
    expect([0, 1, 2].map((seed) => pickBody(people, seed).name)).toEqual(['female', 'male', 'female']);
    expect(hashSeed('p1')).toBe(hashSeed('p1'));
  });

  it('share the body geometry and textures, own skeleton and materials; disposing one leaves the body intact (#284)', async () => {
    const people = await loadAsset();
    const body = pickBody(people, 1);
    const sources = skinnedMeshes(body.scene);
    const person = clonePerson(body, { opacity: 0.5, collision: true });
    const copies = skinnedMeshes(person);
    expect(copies).toHaveLength(sources.length);
    copies.forEach((copy, index) => {
      expect(copy.geometry).toBe(sources[index]!.geometry);
      expect(copy.material).not.toBe(sources[index]!.material);
      expect(copy.skeleton).not.toBe(sources[index]!.skeleton);
      const material = copy.material as THREE.MeshStandardMaterial;
      expect(material.opacity).toBe(0.5);
      expect(material.emissive.getHex()).toBe(0x7f1d1d);
    });
    let disposed = false;
    for (const mesh of sources) mesh.geometry.addEventListener('dispose', () => (disposed = true));
    disposeObject(person);
    expect(disposed).toBe(false);
    expect((sources[0]!.material as THREE.MeshStandardMaterial).opacity).toBe(1);
  });

  it('measure as lib/person-measures says: hips, seat, buttocks, shins', async () => {
    const people = await loadAsset();
    for (const body of people.bodies) {
      const measures = PERSON_MEASURES[body.name];
      const { pelvis, vertices } = posed(body, PEOPLE_CLIPS.sitIdle, 1);
      expect(-pelvis.z).toBeCloseTo(measures.sitHipBack, 2);
      // The seat of the trousers: what sits under the hips, out to the side of neither leg.
      const seat = vertices.filter((v) => v.y > 0.3 && v.y < pelvis.y && Math.abs(v.x - pelvis.x) < 0.22 && v.z < pelvis.z + 0.1);
      const lowest = Math.min(...seat.map((v) => v.y));
      expect(Math.abs(lowest - measures.sitSurfaceHeight)).toBeLessThan(0.015);
      const back = Math.min(...seat.map((v) => v.z));
      expect(Math.abs(pelvis.z - back - measures.buttocksBehindHips)).toBeLessThan(0.015);
      // The backs of the lower legs, below the seat surface: what a solid seat front must clear.
      const shins = vertices.filter((v) => v.y > 0.06 && v.y < measures.sitSurfaceHeight && Math.abs(v.x - pelvis.x) < 0.3 && v.z > pelvis.z + 0.15);
      expect(Math.abs(Math.min(...shins.map((v) => v.z)) - pelvis.z - measures.shinsAheadOfHips)).toBeLessThan(0.015);
      // Seated, the feet are on the floor.
      expect(Math.abs(Math.min(...vertices.map((v) => v.y)))).toBeLessThan(0.03);
    }
  });

  it('sit down, sit and stand up from one spot; walk in place', async () => {
    const people = await loadAsset();
    for (const body of people.bodies) {
      const down = findClip(body, PEOPLE_CLIPS.sitDown)!;
      const landed = posed(body, PEOPLE_CLIPS.sitDown, down.duration - 0.01).pelvis;
      expect(landed.distanceTo(posed(body, PEOPLE_CLIPS.standUp, 0).pelvis)).toBeLessThan(0.02);
      expect(landed.distanceTo(posed(body, PEOPLE_CLIPS.sitIdle, 1).pelvis)).toBeLessThan(0.03);
      const walk = findClip(body, PEOPLE_CLIPS.walk)!;
      expect(Math.abs(posed(body, PEOPLE_CLIPS.walk, walk.duration - 0.01).pelvis.z)).toBeLessThan(0.1);
    }
  });
});

describe('buildPerson', () => {
  it('draws the procedural figure until the model has loaded', () => {
    const group = buildPerson({ THREE, item: adult, hasCollision: false, baseColor: adult.color, opacity: 1 });
    expect(skinnedMeshes(group)).toHaveLength(0);
  });

  it('draws the body the id picks, sized to the item', async () => {
    setPeopleModelForTests(await loadAsset());
    const group = buildPerson({ THREE, item: adult, hasCollision: false, baseColor: adult.color, opacity: 1 });
    expect(skinnedMeshes(group).length).toBeGreaterThan(0);
    const box = new THREE.Box3().setFromObject(group, true);
    expect(box.max.y).toBeGreaterThan(1.5);
    expect(box.max.y).toBeLessThan(1.7);
  });
});
