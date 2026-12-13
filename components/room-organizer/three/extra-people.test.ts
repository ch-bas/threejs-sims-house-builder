import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { DOOR_STEP, knockClipTime, knockHits } from '../lib/delivery-visit';
import { ALL_BODIES, CHILD_BODIES, CHILD_SEATED, DELIVERY_BODY, PERSON_MEASURES, WORK_BODIES, childMeasures } from '../lib/person-measures';
import { RETRY_AFTER_MS, RETRY_MAX_MS, bodyNamed, extraPeopleFailed, loadExtraPeople, loadWorkPeople, resetExtraPeopleForTests, subscribeExtraPeople, workPeopleReady } from './extra-people';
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
function posed(body: PersonBody, clip: string, time: number, size = 1) {
  const person = clonePerson(body);
  person.scale.setScalar((1.75 / body.height) * size);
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
  resetExtraPeopleForTests();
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
    const stop = subscribeExtraPeople(() => settled++);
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
    expect(getPeopleModel()!.bodies.map((body) => body.name)).toEqual(ALL_BODIES.filter((spec) => !spec.child).map((spec) => spec.name));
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
    // Not fetched again during the back-off…
    expect(extraPeopleFailed('work')).toBe(true);
    expect(await loadWorkPeople(THREE)).toBe(false);
    expect(files.asked).toHaveLength(1);
    // …but a later hand-over tries again (#1197 review), and then it comes.
    files.answering.add('people-rb-work');
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS);
    expect(extraPeopleFailed('work')).toBe(false);
    const again = loadWorkPeople(THREE);
    await vi.advanceTimersByTimeAsync(100);
    expect(await again).toBe(true);
    expect(files.asked).toHaveLength(2);
    expect(workPeopleReady()).toBe(true);
  });

  it('backs off twice as long after a second failure in a row', async () => {
    setPeopleModelForTests(await firstFile());
    vi.useFakeTimers();
    void loadWorkPeople(THREE);
    await vi.advanceTimersByTimeAsync(MORE_PEOPLE_TIMEOUT_MS + 100);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS);
    void loadWorkPeople(THREE);
    await vi.advanceTimersByTimeAsync(MORE_PEOPLE_TIMEOUT_MS + 100);
    expect(files.asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS);
    expect(extraPeopleFailed('work')).toBe(true);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_MS);
    expect(extraPeopleFailed('work')).toBe(false);
    expect(RETRY_MAX_MS).toBeGreaterThan(2 * RETRY_AFTER_MS);
  });
});

describe('the children (#1197)', () => {
  async function withChildren(): Promise<PeopleModel> {
    files.answering.add('people-rb-children');
    setPeopleModelForTests(await firstFile());
    expect(await loadExtraPeople(THREE, 'children')).toBe(true);
    return getPeopleModel()!;
  }

  it('are fetched only when asked for, and play their gender’s clips with the hips scaled to their size', async () => {
    const model = await withChildren();
    expect(files.asked).toHaveLength(1);
    expect(files.asked[0]).toContain('people-rb-children');
    for (const spec of CHILD_BODIES) {
      const child = model.bodies.find((body) => body.name === spec.name)!;
      const adult = model.bodies.find((body) => body.name === spec.skeleton)!;
      expect(child.hipScale, spec.name).toBeGreaterThan(0.75);
      expect(child.hipScale, spec.name).toBeLessThan(0.85);
      // Drawn at its own size.
      expect(child.height).toBe(1.75);
      expect(child.sitSurfaceHeight).toBeCloseTo(CHILD_SEATED[spec.name]!.sitSurfaceHeight, 9)
      expect(child.walkClipSpeed).toBeCloseTo(childMeasures(spec.name, spec.skeleton, child.hipScale!).walkClipSpeed, 9);
      const own = findClip(child, PEOPLE_CLIPS.walk)!;
      const theirs = findClip(adult, PEOPLE_CLIPS.walk)!;
      expect(own).not.toBe(theirs);
      const hips = (clip: THREE.AnimationClip) => clip.tracks.find((track) => track.name === 'Bip01_Pelvis.position')!.values;
      expect(hips(own)[1]).toBeCloseTo(hips(theirs)[1]! * child.hipScale!, 6);
      // The other tracks are the adult's own.
      expect(own.tracks.find((track) => track.name === 'Bip01_Spine.quaternion')).toBe(theirs.tracks.find((track) => track.name === 'Bip01_Spine.quaternion'));
      expect(adult.hipScale).toBeUndefined();
    }
  });

  it('stand and walk with their feet on the ground, a child’s height', async () => {
    const model = await withChildren();
    for (const spec of CHILD_BODIES) {
      const child = model.bodies.find((body) => body.name === spec.name)!;
      const standing = posed(child, PEOPLE_CLIPS.idle, 0.5).vertices;
      expect(Math.abs(Math.min(...standing.map((v) => v.y))), spec.name).toBeLessThan(0.03);
      const tall = Math.max(...standing.map((v) => v.y));
      expect(tall, spec.name).toBeGreaterThan(1.1);
      expect(tall, spec.name).toBeLessThan(1.5);
      const walk = findClip(child, PEOPLE_CLIPS.walk)!;
      for (const t of [0.2, walk.duration / 2]) {
        expect(Math.abs(Math.min(...posed(child, PEOPLE_CLIPS.walk, t).vertices.map((v) => v.y))), `${spec.name} walk ${t}`).toBeLessThan(0.04);
      }
    }
  });

  it('sit where their scaled measures say: hips back, the seat of the trousers; on an adult seat the feet hang', async () => {
    const model = await withChildren();
    for (const spec of CHILD_BODIES) {
      const child = model.bodies.find((body) => body.name === spec.name)!;
      const { pelvis, vertices } = posed(child, PEOPLE_CLIPS.sitIdle, 1);
      expect(Math.abs(-pelvis.z - child.sitHipBack), spec.name).toBeLessThan(0.005);
      const seat = vertices.filter((v) => v.y > 0.2 && v.y < pelvis.y && Math.abs(v.x - pelvis.x) < 0.18 && v.z < pelvis.z + 0.1);
      const lowest = Math.min(...seat.map((v) => v.y));
      expect(Math.abs(lowest - child.sitSurfaceHeight), spec.name).toBeLessThan(0.005);
      const back = pelvis.z - Math.min(...seat.map((v) => v.z));
      expect(Math.abs(back - child.buttocksBehindHips), spec.name).toBeLessThan(0.005);
      // Lifted onto a 0.45 m chair (the walkers' sitLift), the feet are off the floor.
      const lift = 0.45 - child.sitSurfaceHeight;
      expect(lift, spec.name).toBeGreaterThan(0.05);
      expect(lift, spec.name).toBeLessThan(0.2);
      expect(Math.min(...vertices.map((v) => v.y)) + lift, spec.name).toBeGreaterThan(0.04);
    }
  });

  it('sized by age (0.8 to 1), still stand on the floor and sit where their measures say, scaled', async () => {
    const model = await withChildren();
    for (const spec of CHILD_BODIES) {
      const child = model.bodies.find((body) => body.name === spec.name)!;
      for (const size of [0.8, 0.9]) {
        const standing = posed(child, PEOPLE_CLIPS.walk, 0.3, size).vertices;
        expect(Math.abs(Math.min(...standing.map((v) => v.y))), `${spec.name} ${size}`).toBeLessThan(0.04);
        const { pelvis, vertices } = posed(child, PEOPLE_CLIPS.sitIdle, 1, size);
        // The walkers scale the measures with the walker (`npc.scale`).
        expect(Math.abs(-pelvis.z - child.sitHipBack * size), `${spec.name} ${size}`).toBeLessThan(0.005);
        const seat = vertices.filter((v) => v.y > 0.15 && v.y < pelvis.y && Math.abs(v.x - pelvis.x) < 0.18 && v.z < pelvis.z + 0.1);
        expect(Math.abs(Math.min(...seat.map((v) => v.y)) - child.sitSurfaceHeight * size), `${spec.name} ${size}`).toBeLessThan(0.005);
      }
    }
  });

  it('take the everyday clips scaled, whichever comes first', async () => {
    files.answering.add('people-rb-more');
    files.answering.add('people-rb-clips');
    const model = await withChildren();
    setPeopleModelForTests(model, false);
    await loadMorePeople(THREE);
    const girl = getPeopleModel()!.bodies.find((body) => body.name === 'girl')!;
    const woman = getPeopleModel()!.bodies.find((body) => body.name === 'female')!;
    const hips = (clip: THREE.AnimationClip) => clip.tracks.find((track) => track.name === 'Bip01_Pelvis.position')!.values;
    expect(hips(findClip(girl, PEOPLE_CLIPS.sitTable)!)[1]).toBeCloseTo(hips(findClip(woman, PEOPLE_CLIPS.sitTable)!)[1]! * girl.hipScale!, 6);
  });
});
