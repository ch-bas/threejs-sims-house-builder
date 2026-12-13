import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { PERSON_BODIES } from '../lib/person-measures';
import { MAX_SHARP_BODIES } from '../lib/sharp-people';
import { disposeObject } from './builder-utils';
import { PEOPLE_CLIPS, type PeopleModel, type PersonBody, addSkeletonClips, clonePerson, findClip, personBodyName, preparePeopleModel } from './people-model';
import { type SharpBody, createSharpPeople, freeSharpBody, hasSharpBody, sharpBodyFrom, sharpBodyOf, sharpenPerson, softenPerson } from './sharp-people';

let model: PeopleModel | null = null;
async function loadAll(): Promise<PeopleModel> {
  if (model) return model;
  const first = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  const firstModel = preparePeopleModel(THREE, first.scenes, first.animations, cloneSkinned);
  const more = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-more.glb'), '');
  const clips = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-clips.glb'), '');
  model = addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, firstModel), clips.animations);
  return model;
}

async function sharpOf(name: string): Promise<SharpBody> {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(`people-rb-sharp-${name}.glb`), '');
  return sharpBodyFrom(name, gltf.scene);
}

const skinned = (root: THREE.Object3D) => {
  const found: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node as THREE.SkinnedMesh);
  });
  return found;
};

/** A person posed in `clip` at `time`, scaled to 1.75 m. */
function posedPerson(body: PersonBody, clip: string, time: number) {
  const person = clonePerson(body);
  person.scale.setScalar(1.75 / body.height);
  const mixer = new THREE.AnimationMixer(person);
  mixer.clipAction(findClip(body, clip)!).play();
  mixer.setTime(time);
  return { person, mixer };
}

/** The skinned vertices' world box. */
function skinnedBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const mesh of skinned(root)) {
    mesh.skeleton.update();
    const count = mesh.geometry.getAttribute('position').count;
    for (let i = 0; i < count; i++) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
  }
  return box;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the sharp bodies (#1208)', () => {
  it('every body has one, with more triangles than its light body and a part for each of its parts', async () => {
    const { bodies } = await loadAll();
    expect(bodies.map((body) => body.name)).toEqual(PERSON_BODIES.map((spec) => spec.name));
    for (const body of bodies) {
      expect(hasSharpBody(body.name)).toBe(true);
      const sharp = await sharpOf(body.name);
      const light = skinned(body.scene);
      expect(sharp.parts.size, body.name).toBe(light.length);
      let lightTriangles = 0;
      let sharpTriangles = 0;
      for (const mesh of light) {
        const part = sharp.parts.get((mesh.material as THREE.Material).name);
        expect(part, `${body.name} ${(mesh.material as THREE.Material).name}`).toBeDefined();
        expect(part!.boneInverses.length).toBe(mesh.skeleton.bones.length);
        lightTriangles += mesh.geometry.index!.count / 3;
        sharpTriangles += part!.geometry.index!.count / 3;
      }
      expect(sharpTriangles, body.name).toBeGreaterThan(lightTriangles * 1.3);
    }
  });

  it('a sharpened person keeps its skeleton and pose, and stands where the light one did', async () => {
    const { bodies } = await loadAll();
    for (const body of bodies) {
      const { person, mixer } = posedPerson(body, PEOPLE_CLIPS.sitDown, 1.2);
      const lightBox = skinnedBox(person);
      const skeletons = skinned(person).map((mesh) => mesh.skeleton);
      const geometries = skinned(person).map((mesh) => mesh.geometry);
      const sharp = await sharpOf(body.name);
      expect(sharpenPerson(person, sharp)).toBe(true);
      expect(sharpBodyOf(person)).toBe(sharp);
      expect(skinned(person).map((mesh) => mesh.skeleton)).toEqual(skeletons);
      expect(mixer.time).toBeCloseTo(1.2);
      const sharpBox = skinnedBox(person);
      // The same pose: the box moves by no more than the hair of a finer mesh.
      expect(sharpBox.min.distanceTo(lightBox.min), body.name).toBeLessThan(0.03);
      expect(sharpBox.max.distanceTo(lightBox.max), body.name).toBeLessThan(0.03);
      expect(softenPerson(person)).toBe(true);
      expect(skinned(person).map((mesh) => mesh.geometry)).toEqual(geometries);
      expect(softenPerson(person)).toBe(false);
    }
  });

  it('swaps the maps in their slot and puts the light ones back', async () => {
    const { bodies } = await loadAll();
    const body = bodies[0]!;
    const person = clonePerson(body);
    const lightMap = new THREE.Texture();
    for (const mesh of skinned(person)) (mesh.material as THREE.MeshStandardMaterial).map = lightMap;
    const sharp = await sharpOf(body.name);
    const sharpMap = new THREE.Texture();
    const parts = sharp.parts as unknown as Map<string, { map: THREE.Texture | null }>;
    for (const part of parts.values()) part.map = sharpMap;
    const boneInverses = skinned(person).map((mesh) => mesh.skeleton.boneInverses);
    sharpenPerson(person, sharp);
    for (const mesh of skinned(person)) expect((mesh.material as THREE.MeshStandardMaterial).map).toBe(sharpMap);
    softenPerson(person);
    for (const mesh of skinned(person)) expect((mesh.material as THREE.MeshStandardMaterial).map).toBe(lightMap);
    expect(skinned(person).map((mesh) => mesh.skeleton.boneInverses)).toEqual(boneInverses);
  });

  it('refuses another body\'s sharp file and changes nothing', async () => {
    const { bodies } = await loadAll();
    const person = clonePerson(bodies[0]!);
    const geometries = skinned(person).map((mesh) => mesh.geometry);
    expect(sharpenPerson(person, await sharpOf('male'))).toBe(false);
    expect(skinned(person).map((mesh) => mesh.geometry)).toEqual(geometries);
    expect(sharpBodyOf(person)).toBeNull();
  });

  it('a person disposed while sharp leaves the shared sharp geometry alone', async () => {
    const { bodies } = await loadAll();
    const person = clonePerson(bodies[1]!);
    const sharp = await sharpOf(bodies[1]!.name);
    sharpenPerson(person, sharp);
    const spies = [...sharp.parts.values()].map((part) => vi.spyOn(part.geometry, 'dispose'));
    disposeObject(person);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    freeSharpBody(sharp);
    for (const spy of spies) expect(spy).toHaveBeenCalled();
  });
});

describe('createSharpPeople (#1208)', () => {
  /** A scene with one person `distance` metres in front of the camera. */
  async function stage(distance: number) {
    const { bodies } = await loadAll();
    const body = bodies[2]!;
    const scene = new THREE.Scene();
    const person = clonePerson(body);
    person.position.set(0, 0, -distance);
    scene.add(person);
    const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 100);
    camera.position.set(0, 0.9, 0);
    camera.updateMatrixWorld();
    const sharp = await sharpOf(body.name);
    const load = vi.fn(async (name: string) => (name === body.name ? sharp : null));
    return { scene, person, camera, sharp, load };
  }

  it('fetches a close person\'s sharp body, dresses it in place, and frees it when EXPLORE ends', async () => {
    const { scene, person, camera, sharp, load } = await stage(2);
    expect(personBodyName(person)).toBe('female2');
    const people = createSharpPeople({ THREE, load });
    expect(people.step(scene, camera, 'close', 0)).toBe(false);
    expect(load).toHaveBeenCalledWith('female2');
    await Promise.resolve();
    await Promise.resolve();
    expect(people.step(scene, camera, 'close', 0.25)).toBe(true);
    expect(sharpBodyOf(person)).toBe(sharp);
    expect(people.stats()).toEqual({ loaded: ['female2'], pending: [], worn: 1 });
    const spies = [...sharp.parts.values()].map((part) => vi.spyOn(part.geometry, 'dispose'));
    expect(people.step(scene, camera, null, 0.5)).toBe(true);
    expect(sharpBodyOf(person)).toBeNull();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
    expect(people.stats()).toEqual({ loaded: [], pending: [], worn: 0 });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('leaves a far person light in EXPLORE, and takes it in photo mode', async () => {
    const { scene, person, camera, load } = await stage(8);
    const people = createSharpPeople({ THREE, load });
    people.step(scene, camera, 'close', 0);
    expect(load).not.toHaveBeenCalled();
    people.step(scene, camera, 'photo', 0.25);
    await Promise.resolve();
    await Promise.resolve();
    expect(people.step(scene, camera, 'photo', 0.5)).toBe(true);
    expect(sharpBodyOf(person)).not.toBeNull();
    // Out of photo mode, still exploring: too far, back to light; the body lingers, then goes.
    expect(people.step(scene, camera, 'close', 0.75)).toBe(true);
    expect(sharpBodyOf(person)).toBeNull();
    expect(people.stats().loaded).toEqual(['female2']);
    people.step(scene, camera, 'close', 20);
    expect(people.stats().loaded).toEqual([]);
    people.release();
  });

  it('a hidden person is not sharpened, and one hidden while sharp goes back', async () => {
    const { scene, person, camera, load } = await stage(2);
    const people = createSharpPeople({ THREE, load });
    person.visible = false;
    people.step(scene, camera, 'close', 0);
    expect(load).not.toHaveBeenCalled();
    person.visible = true;
    people.step(scene, camera, 'close', 0.25);
    await Promise.resolve();
    await Promise.resolve();
    people.step(scene, camera, 'close', 0.5);
    expect(sharpBodyOf(person)).not.toBeNull();
    person.visible = false;
    expect(people.step(scene, camera, 'close', 0.75)).toBe(true);
    expect(sharpBodyOf(person)).toBeNull();
    people.release();
  });

  it('frees a body that lands after release', async () => {
    const { scene, camera, sharp } = await stage(2);
    let land: (value: SharpBody) => void = () => {};
    const load = vi.fn(() => new Promise<SharpBody | null>((resolve) => (land = resolve)));
    const people = createSharpPeople({ THREE, load });
    people.step(scene, camera, 'close', 0);
    people.release();
    const spies = [...sharp.parts.values()].map((part) => vi.spyOn(part.geometry, 'dispose'));
    land(sharp);
    await Promise.resolve();
    await Promise.resolve();
    for (const spy of spies) expect(spy).toHaveBeenCalled();
    expect(people.stats().loaded).toEqual([]);
  });

  it('uploads the maps ahead of the swap', async () => {
    const { scene, camera, sharp, load } = await stage(2);
    const map = new THREE.Texture();
    for (const part of (sharp.parts as unknown as Map<string, { map: THREE.Texture | null }>).values()) part.map = map;
    const prepare = vi.fn();
    const people = createSharpPeople({ THREE, load, prepare });
    people.step(scene, camera, 'close', 0);
    await Promise.resolve();
    await Promise.resolve();
    expect(prepare).toHaveBeenCalledWith(map);
    people.release();
  });

  /** One person of each body in a row, two metres apart, `distance` in front of the camera; loads land when `land()` is called. */
  async function party(distance = 6) {
    const { bodies } = await loadAll();
    const scene = new THREE.Scene();
    const people = new Map<string, THREE.Object3D>();
    bodies.forEach((body, i) => {
      const person = clonePerson(body);
      person.position.set((i - 3.5) * 2, 0, -distance);
      scene.add(person);
      people.set(body.name, person);
    });
    const sharps = new Map(await Promise.all(bodies.map(async (body) => [body.name, await sharpOf(body.name)] as const)));
    const waiting: Array<() => void> = [];
    const load = vi.fn((name: string) => new Promise<SharpBody | null>((resolve) => waiting.push(() => resolve(sharps.get(name) ?? null))));
    const land = async () => {
      for (const resolve of waiting.splice(0)) resolve();
      await Promise.resolve();
      await Promise.resolve();
    };
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0.9, 0);
    const look = (x: number) => {
      camera.lookAt(x, 0.9, -distance);
      camera.updateMatrixWorld();
    };
    return { scene, people, camera, look, load, land, bodies };
  }

  it('panning across a party in photo mode never holds more than the cap (#1208 review)', async () => {
    const { scene, camera, look, load, land } = await party();
    const manager = createSharpPeople({ THREE, load });
    let now = 0;
    // Left to right and back, a check every quarter second, loads landing between.
    for (const x of [-7, -5, -3, -1, 1, 3, 5, 7, 5, 3, 1, -1, -3, -5, -7]) {
      look(x);
      manager.step(scene, camera, 'photo', (now += 0.25));
      const { loaded, pending } = manager.stats();
      expect(loaded.length + pending.length).toBeLessThanOrEqual(MAX_SHARP_BODIES + 1);
      await land();
      manager.step(scene, camera, 'photo', (now += 0.25));
      expect(manager.stats().loaded.length).toBeLessThanOrEqual(MAX_SHARP_BODIES);
    }
    manager.release();
  });

  it('at the cap a worn body stays until its replacement is in, then both swap in one step (#1208 review)', async () => {
    const { scene, people, camera, look, load, land, bodies } = await party(8);
    // Four people near, in view; the other four far out of reach.
    const near = bodies.slice(0, 4).map((body) => body.name);
    const newcomer = bodies[4]!.name;
    for (const body of bodies.slice(4)) people.get(body.name)!.position.set(0, 0, 60);
    near.forEach((name, i) => people.get(name)!.position.set(i - 1.5, 0, -(6 + i)));
    look(0);
    const manager = createSharpPeople({ THREE, load });
    manager.step(scene, camera, 'photo', 0);
    await land();
    manager.step(scene, camera, 'photo', 0.25);
    expect(near.every((name) => sharpBodyOf(people.get(name)!))).toBe(true);
    // A fifth walks up, just nearer than the farthest sharp one: within the margin, nothing changes.
    const farthest = people.get(near[3]!)!;
    people.get(newcomer)!.position.set(0.5, 0, -8.5);
    manager.step(scene, camera, 'photo', 0.5);
    expect(load).not.toHaveBeenCalledWith(newcomer);
    // Clearly nearer: its body is fetched, the farthest stays sharp meanwhile.
    people.get(newcomer)!.position.set(0.5, 0, -4);
    manager.step(scene, camera, 'photo', 0.75);
    expect(load).toHaveBeenCalledWith(newcomer);
    expect(sharpBodyOf(farthest)).not.toBeNull();
    expect(manager.waiting()).toBe(true);
    manager.step(scene, camera, 'photo', 1);
    expect(sharpBodyOf(farthest)).not.toBeNull();
    await land();
    expect(manager.step(scene, camera, 'photo', 1.25)).toBe(true);
    expect(sharpBodyOf(people.get(newcomer)!)).not.toBeNull();
    expect(sharpBodyOf(farthest)).toBeNull();
    expect(manager.waiting()).toBe(false);
    expect(manager.stats().worn).toBe(4);
    expect(manager.stats().loaded).toHaveLength(MAX_SHARP_BODIES);
    manager.release();
  });

  it('a clip keeps the set it started with; a panorama sharpens all round its eye (#1208 review)', async () => {
    const { scene, people, camera, look, load, land, bodies } = await party(3);
    const behind = people.get(bodies[0]!.name)!;
    behind.position.set(0, 0, 3);
    for (const body of bodies.slice(2)) people.get(body.name)!.position.set(0, 0, 60);
    const ahead = people.get(bodies[1]!.name)!;
    ahead.position.set(0, 0, -3);
    look(0);
    const manager = createSharpPeople({ THREE, load });
    manager.step(scene, camera, 'photo', 0);
    await land();
    manager.step(scene, camera, 'photo', 0.25);
    expect(sharpBodyOf(ahead)).not.toBeNull();
    expect(sharpBodyOf(behind)).toBeNull();
    // Recording: the one ahead walks off-frame, nobody changes.
    ahead.position.set(0, 0, 60);
    expect(manager.step(scene, camera, 'photo', 0.5, { frozen: true })).toBe(false);
    expect(sharpBodyOf(ahead)).not.toBeNull();
    ahead.position.set(0, 0, -3);
    // A panorama: the one behind the camera wants its sharp body too.
    manager.step(scene, camera, 'photo', 0.75, { anyDirection: true, from: { x: 0, y: 1.6, z: 0 } });
    expect(manager.waiting()).toBe(true);
    await land();
    manager.step(scene, camera, 'photo', 1, { anyDirection: true });
    expect(sharpBodyOf(behind)).not.toBeNull();
    expect(manager.waiting()).toBe(false);
    manager.release();
  });

  it('skips people whose body has no sharp file (the work clothes, the children) without fetching', async () => {
    const household = await loadAll();
    const extra = async (file: 'people-rb-work.glb' | 'people-rb-children.glb') => {
      const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
      return preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned, household).bodies.filter((body) => !household.bodies.includes(body));
    };
    const bodies = [...(await extra('people-rb-work.glb')), ...(await extra('people-rb-children.glb'))];
    expect(bodies.map((body) => body.name).sort()).toEqual(['boy', 'builder', 'business', 'delivery', 'girl', 'medic', 'pilot']);
    const scene = new THREE.Scene();
    bodies.forEach((body, i) => {
      const person = clonePerson(body);
      // A child is drawn at 0.8 to 1 of its size.
      person.scale.setScalar(i % 2 ? 0.8 : 1);
      person.position.set(i * 0.6 - 2, 0, -2);
      scene.add(person);
      expect(hasSharpBody(personBodyName(person)!)).toBe(false);
    });
    const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 100);
    camera.position.set(0, 0.9, 0);
    camera.updateMatrixWorld();
    const load = vi.fn(async () => null);
    const people = createSharpPeople({ THREE, load });
    expect(people.step(scene, camera, 'photo', 0)).toBe(false);
    expect(people.step(scene, camera, 'close', 0.25, { anyDirection: true })).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(people.waiting()).toBe(false);
    expect(people.stats()).toEqual({ loaded: [], pending: [], worn: 0 });
  });
});
