import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { DOOR_STEP, knockClipTime, knockHits } from '../lib/delivery-visit';
import { ALL_BODIES, DELIVERY_BODY, PERSON_MEASURES, WORK_BODIES } from '../lib/person-measures';
import {
  MORE_PEOPLE_TIMEOUT_MS,
  PEOPLE_CLIPS,
  type PeopleModel,
  type PersonBody,
  clonePerson,
  findClip,
  getPeopleModel,
  loadMorePeople,
  preparePeopleModel,
  releasePeopleGeometry,
  setPeopleModelForTests,
} from './people-model';
import { bodyNamed, loadWorkPeople, resetWorkPeopleForTests, subscribeWorkPeople, workPeopleReady } from './work-people';

// #1207: the people in work clothes, people-rb-work.glb, fetched only when one is shown.

/** Which files answer (parsed from disk, without images); the rest stall. Every URL asked for is kept. */
const files = vi.hoisted(() => ({ answering: new Set<string>(), asked: [] as string[] }));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three/examples/jsm/loaders/GLTFLoader.js')>();
  const { peopleGlbWithoutImages: glb } = await import('../lib/__testfixtures__/people-glb');
  return {
    GLTFLoader: class extends actual.GLTFLoader {
      override loadAsync(url: string): Promise<never> {
        files.asked.push(url);
        for (const name of files.answering) {
          if (url.includes(name)) return this.parseAsync(glb(`${name}.glb` as 'people-rb-work.glb'), '') as Promise<never>;
        }
        return new Promise<never>(() => {});
      }
    },
  };
});

const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');

async function firstFile(): Promise<PeopleModel> {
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

/** A body scaled to 1.75 m and posed at `time` in `clip`: its world vertices and hips. */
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
  return { vertices, pelvis };
}

afterEach(() => {
  vi.useRealTimers();
  files.answering.clear();
  files.asked.length = 0;
  setPeopleModelForTests(null);
  resetWorkPeopleForTests();
  releasePeopleGeometry();
});

describe('loadWorkPeople', () => {
  it('fetches nothing until the first people file is in', async () => {
    files.answering.add('people-rb-work');
    expect(await loadWorkPeople(THREE)).toBe(false);
    expect(files.asked).toEqual([]);
    expect(workPeopleReady()).toBe(false);
  });

  it('adds the five work bodies to the model, each on the clips of its own skeleton, the same scale as the first body on it', async () => {
    files.answering.add('people-rb-work');
    const first = await firstFile();
    setPeopleModelForTests(first);
    let settled = 0;
    const stop = subscribeWorkPeople(() => settled++);
    expect(await loadWorkPeople(THREE)).toBe(true);
    stop();
    expect(settled).toBe(1);
    expect(files.asked).toHaveLength(1);
    expect(files.asked[0]).toContain('people-rb-work');
    expect(workPeopleReady()).toBe(true);
    const model = getPeopleModel()!;
    expect(model.bodies.map((body) => body.name)).toEqual(['female', 'male', ...WORK_BODIES.map((spec) => spec.name)]);
    for (const spec of WORK_BODIES) {
      const body = model.bodies.find((candidate) => candidate.name === spec.name)!;
      const reference = model.bodies.find((candidate) => candidate.name === spec.skeleton)!;
      expect(body.skeleton, spec.name).toBe(spec.skeleton);
      expect(body.animations, spec.name).toBe(reference.animations);
      expect(body.height, spec.name).toBe(reference.height);
      expect(skinnedMeshes(body.scene).length, spec.name).toBeGreaterThan(0);
    }
    // Asked again, nothing is fetched again.
    expect(await loadWorkPeople(THREE)).toBe(true);
    expect(files.asked).toHaveLength(1);
  });

  it('measure as lib/person-measures says for their skeleton, so they sit, walk and stand on the floor like the others', async () => {
    files.answering.add('people-rb-work');
    setPeopleModelForTests(await firstFile());
    await loadWorkPeople(THREE);
    const model = getPeopleModel()!;
    for (const spec of WORK_BODIES) {
      const body = model.bodies.find((candidate) => candidate.name === spec.name)!;
      const measures = PERSON_MEASURES[body.skeleton];
      const { pelvis, vertices } = posed(body, PEOPLE_CLIPS.sitIdle, 1);
      expect(Math.abs(-pelvis.z - measures.sitHipBack), spec.name).toBeLessThan(0.015);
      // The seat of the trousers on the seat the pose suits; no deeper into the backrest, no
      // nearer the seat's front than the everyday bodies on the skeleton (lib/person-measures).
      const seat = vertices.filter((v) => v.y > 0.3 && v.y < pelvis.y && Math.abs(v.x - pelvis.x) < 0.22 && v.z < pelvis.z + 0.1);
      expect(Math.abs(Math.min(...seat.map((v) => v.y)) - measures.sitSurfaceHeight), spec.name).toBeLessThan(0.015);
      expect(pelvis.z - Math.min(...seat.map((v) => v.z)), spec.name).toBeLessThanOrEqual(measures.buttocksBehindHips + 0.002);
      const shins = vertices.filter((v) => v.y > 0.06 && v.y < measures.sitSurfaceHeight - 0.04 && Math.abs(v.x - pelvis.x) < 0.3 && v.z > pelvis.z + 0.1);
      expect(Math.min(...shins.map((v) => v.z)) - pelvis.z, spec.name).toBeGreaterThanOrEqual(measures.shinsAheadOfHips - 0.002);
      // Seated, the feet are on the floor: a rig on the other skeleton's clips would put them through it.
      expect(Math.abs(Math.min(...vertices.map((v) => v.y))), spec.name).toBeLessThan(0.03);
      const standing = posed(body, PEOPLE_CLIPS.idle, 0.5).vertices;
      expect(Math.abs(Math.min(...standing.map((v) => v.y))), spec.name).toBeLessThan(0.03);
      const walk = findClip(body, PEOPLE_CLIPS.walk)!;
      expect(Math.abs(posed(body, PEOPLE_CLIPS.walk, walk.duration - 0.01).pelvis.z), spec.name).toBeLessThan(0.1);
    }
  });

  it('the delivery knocks at chest height, the knuckles at the door (#1207 review)', async () => {
    files.answering.add('people-rb-work');
    setPeopleModelForTests(await firstFile());
    await loadWorkPeople(THREE);
    const body = getPeopleModel()!.bodies.find((spec) => spec.name === DELIVERY_BODY)!;
    for (const hit of knockHits()) {
      const person = clonePerson(body);
      person.scale.setScalar(1.75 / body.height);
      const mixer = new THREE.AnimationMixer(person);
      const action = mixer.clipAction(findClip(body, PEOPLE_CLIPS.interact)!);
      action.play();
      mixer.setTime(knockClipTime(hit));
      person.updateMatrixWorld(true);
      const hand = person.getObjectByName('Bip01_R_Hand')!.getWorldPosition(new THREE.Vector3());
      expect(hand.y).toBeGreaterThan(1.1);
      expect(hand.y).toBeLessThan(1.4);
      // The hand's farthest point (the knuckles) just clear of the leaf: its
      // face is half the leaf (`item.depth * 0.5`, 6 cm on a 12 cm door) out
      // from the door's line, DOOR_STEP ahead; a centimetre or two short of it.
      let reach = Number.NEGATIVE_INFINITY;
      for (const mesh of skinnedMeshes(person)) {
        mesh.skeleton.update();
        const position = mesh.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < position.count; i++) {
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
          if (v.distanceTo(hand) < 0.2) reach = Math.max(reach, v.z);
        }
      }
      const leafFace = DOOR_STEP - 0.03;
      expect(leafFace - reach).toBeGreaterThan(0.005);
      expect(leafFace - reach).toBeLessThan(0.05);
    }
  });

  it('keeps them when the second file lands after them', async () => {
    files.answering.add('people-rb-work');
    files.answering.add('people-rb-more');
    files.answering.add('people-rb-clips');
    setPeopleModelForTests(await firstFile(), false);
    await loadWorkPeople(THREE);
    await loadMorePeople(THREE);
    expect(getPeopleModel()!.bodies.map((body) => body.name)).toEqual(ALL_BODIES.map((spec) => spec.name));
    expect(workPeopleReady()).toBe(true);
    // The everyday clips reach the work bodies too.
    const builder = getPeopleModel()!.bodies.find((body) => body.name === 'builder')!;
    expect(findClip(builder, PEOPLE_CLIPS.sitTable)).not.toBeNull();
  });

  it('gives up after the timeout: a client keeps an everyday body on its skeleton', async () => {
    const first = await firstFile();
    setPeopleModelForTests(first);
    vi.useFakeTimers();
    let result: boolean | undefined;
    void loadWorkPeople(THREE).then((ready) => (result = ready));
    await vi.advanceTimersByTimeAsync(MORE_PEOPLE_TIMEOUT_MS + 100);
    expect(result).toBe(false);
    expect(workPeopleReady()).toBe(false);
    expect(bodyNamed(getPeopleModel()!, 'pilot', 1).name).toBe('female');
    expect(bodyNamed(getPeopleModel()!, 'medic', 0).name).toBe('male');
    // Failed for good: never fetched again.
    expect(await loadWorkPeople(THREE)).toBe(false);
    expect(files.asked).toHaveLength(1);
  });
});
