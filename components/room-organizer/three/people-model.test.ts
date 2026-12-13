import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { PERSON_BODIES, PERSON_MEASURES } from '../lib/person-measures';
import { tableSitPlaces } from '../lib/table-sit';
import { disposeObject } from './builder-utils';
import { buildPerson, placedPose } from './builders/builders-people';
import {
  PEOPLE_CLIPS,
  addSkeletonClips,
  type PeopleModel,
  type PersonBody,
  clonePerson,
  findClip,
  hashSeed,
  peopleModelStage,
  pickBody,
  preparePeopleModel,
  releasePeopleGeometry,
  setPeopleModelForTests,
  tableSitFrames,
  upperBodyOver,
} from './people-model';
import { createPersonFace } from './person-face';
import type { FurnitureItem } from '../lib/types';

async function loadAsset(): Promise<PeopleModel> {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  return preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
}

/** All three files, as the app ends up with them: eight bodies and every clip. */
async function loadAll(): Promise<PeopleModel> {
  const first = await loadAsset();
  const more = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-more.glb'), '');
  const clips = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-clips.glb'), '');
  return addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, first), clips.animations);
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

describe('people-rb.glb and people-rb-more.glb', () => {
  it('ship a woman and a man first, then six more; every body plays every clip', async () => {
    expect((await loadAsset()).bodies.map((body) => body.name)).toEqual(['female', 'male']);
    const people = await loadAll();
    expect(people.bodies.map((body) => body.name)).toEqual(PERSON_BODIES.map((spec) => spec.name));
    for (const body of people.bodies) {
      expect(skinnedMeshes(body.scene).length).toBeGreaterThan(0);
      for (const name of Object.values(PEOPLE_CLIPS)) expect(findClip(body, name), `${body.name} ${name}`).not.toBeNull();
      expect(body.height).toBeGreaterThan(1.6);
      expect(body.height).toBeLessThan(1.9);
    }
  });

  it('every body has a face rig to blink, talk and smile with (#1196)', async () => {
    const people = await loadAll();
    for (const body of people.bodies) {
      const face = createPersonFace(THREE, clonePerson(body));
      expect(face, body.name).not.toBeNull();
      expect(face!.jaw, body.name).not.toBeNull();
      expect(face!.lids.top.length, body.name).toBe(2);
      expect(face!.lids.bottom.length, body.name).toBe(2);
      expect(face!.corners.length, body.name).toBe(2);
    }
  });

  it('the meal sits where the chair clip sits: the seated clips start where sitDown ends (#1194)', async () => {
    const people = await loadAll();
    for (const body of people.bodies.slice(0, 2)) {
      const down = findClip(body, PEOPLE_CLIPS.sitDown)!;
      const seated = posed(body, PEOPLE_CLIPS.sitDown, down.duration).pelvis;
      for (const name of [PEOPLE_CLIPS.sitIdle, PEOPLE_CLIPS.sitTable]) {
        const start = posed(body, name, 0).pelvis;
        expect(start.distanceTo(seated), `${body.name} ${name}`).toBeLessThan(0.04);
      }
    }
  });

  it('joins the seated legs to the phone in the hands, the same length as the seated loop (#1194)', async () => {
    const people = await loadAll();
    const body = people.bodies[0]!;
    const legs = findClip(body, PEOPLE_CLIPS.sitIdle)!;
    const upper = findClip(body, PEOPLE_CLIPS.phoneText)!;
    const joined = upperBodyOver(THREE, legs, upper);
    expect(upperBodyOver(THREE, legs, upper)).toBe(joined);
    expect(joined.duration).toBe(legs.duration);
    expect(Math.abs(upper.duration - legs.duration)).toBeLessThan(0.05);
    const from = (clip: THREE.AnimationClip) => new Set(clip.tracks);
    const own = from(legs);
    const arms = from(upper);
    for (const track of joined.tracks) {
      const bone = track.name.slice(0, track.name.lastIndexOf('.'));
      expect(/Neck|Head|Clavicle|UpperArm|Forearm|Hand/.test(bone) ? arms.has(track) : own.has(track), track.name).toBe(true);
    }
    expect(joined.tracks.some((track) => track.name.startsWith('Bip01_Pelvis'))).toBe(true);
    expect(joined.tracks.some((track) => track.name.startsWith('Bip01_R_Forearm'))).toBe(true);
  });

  it('carries only the three face shapes of the expressions (#1209), on the head', async () => {
    const people = await loadAll();
    for (const body of people.bodies) {
      for (const mesh of skinnedMeshes(body.scene)) {
        const shapes = mesh.geometry.morphAttributes.position;
        const part = (mesh.material as THREE.Material).name;
        if (/_head$/.test(part)) expect(shapes, `${body.name} ${part}`).toHaveLength(3);
        else if (/_body$/.test(part)) expect(shapes).toBeUndefined();
        // A cut-out drawn by the head's mesh shares its shapes; one of its own has none.
        else expect([undefined, 3]).toContain(shapes?.length);
      }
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
    for (const people of [await loadAll(), await loadWithSuffixOn('female'), await loadWithSuffixOn('male')])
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
  it('a seed picks a body in PERSON_BODIES order; until the second file is in, the first body on its skeleton', async () => {
    const all = await loadAll();
    expect([0, 1, 2, 3, 8, 9].map((seed) => pickBody(all, seed).name)).toEqual(['female', 'male', 'female2', 'male2', 'female', 'male']);
    // Eight walkers in a row, all different.
    expect(new Set(Array.from({ length: 8 }, (_, index) => pickBody(all, index).name)).size).toBe(8);
    const first = await loadAsset();
    expect([0, 1, 2, 3, 4, 5].map((seed) => pickBody(first, seed).name)).toEqual(['female', 'male', 'female', 'male', 'female', 'male']);
    expect(hashSeed('p1')).toBe(hashSeed('p1'));
  });

  it("the second file plays the first file's clips, one set per skeleton", async () => {
    const people = await loadAll();
    for (const body of people.bodies) {
      const owner = people.bodies.find((candidate) => candidate.skeleton === body.skeleton)!;
      expect(body.animations, body.name).toBe(owner.animations);
    }
  });

  it('steps 0, 1, 3 as the files load (2 is the bodies in and the clips still loading)', async () => {
    expect(peopleModelStage()).toBe(0);
    setPeopleModelForTests(await loadAsset(), false);
    expect(peopleModelStage()).toBe(1);
    setPeopleModelForTests(await loadAll());
    expect(peopleModelStage()).toBe(3);
  });

  it("frees every body's geometry and textures with releasePeopleGeometry, eight bodies", async () => {
    const people = await loadAll();
    setPeopleModelForTests(people);
    let geometries = 0;
    let disposed = 0;
    for (const body of people.bodies) {
      for (const mesh of skinnedMeshes(body.scene)) {
        geometries++;
        mesh.geometry.addEventListener('dispose', () => disposed++);
      }
    }
    expect(geometries).toBeGreaterThanOrEqual(16);
    releasePeopleGeometry();
    expect(disposed).toBe(geometries);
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

  it('measure as lib/person-measures says for their skeleton, all eight: hips, seat, buttocks, shins', async () => {
    const people = await loadAll();
    for (const body of people.bodies) {
      const measures = PERSON_MEASURES[body.skeleton];
      const { pelvis, vertices } = posed(body, PEOPLE_CLIPS.sitIdle, 1);
      expect(Math.abs(-pelvis.z - measures.sitHipBack), body.name).toBeLessThan(0.015);
      // The seat of the trousers: what sits under the hips, out to the side of neither leg.
      const seat = vertices.filter((v) => v.y > 0.3 && v.y < pelvis.y && Math.abs(v.x - pelvis.x) < 0.22 && v.z < pelvis.z + 0.1);
      const lowest = Math.min(...seat.map((v) => v.y));
      expect(Math.abs(lowest - measures.sitSurfaceHeight), body.name).toBeLessThan(0.015);
      // The skeleton's buttocks are its deepest body's: none sits into the backrest.
      const back = pelvis.z - Math.min(...seat.map((v) => v.z));
      expect(back, body.name).toBeLessThanOrEqual(measures.buttocksBehindHips + 0.002);
      expect(back, body.name).toBeGreaterThan(measures.buttocksBehindHips - 0.08);
      // The backs of the lower legs, more than 4 cm under the seat (above that the thighs rest
      // on its edge): the skeleton's are its nearest body's, what a solid seat front must clear.
      const shins = vertices.filter((v) => v.y > 0.06 && v.y < measures.sitSurfaceHeight - 0.04 && Math.abs(v.x - pelvis.x) < 0.3 && v.z > pelvis.z + 0.1);
      const shin = Math.min(...shins.map((v) => v.z)) - pelvis.z;
      expect(shin, body.name).toBeGreaterThanOrEqual(measures.shinsAheadOfHips - 0.002);
      expect(shin, body.name).toBeLessThan(measures.shinsAheadOfHips + 0.06);
      // Seated, the feet are on the floor.
      expect(Math.abs(Math.min(...vertices.map((v) => v.y))), body.name).toBeLessThan(0.03);
    }
    // Each skeleton's numbers are met exactly by one of its bodies.
    for (const skeleton of ['female', 'male'] as const) {
      const shins = people.bodies.filter((body) => body.skeleton === skeleton).map((body) => {
        const { pelvis, vertices } = posed(body, PEOPLE_CLIPS.sitIdle, 1);
        const below = vertices.filter((v) => v.y > 0.06 && v.y < PERSON_MEASURES[skeleton].sitSurfaceHeight - 0.04 && Math.abs(v.x - pelvis.x) < 0.3 && v.z > pelvis.z + 0.1);
        return Math.min(...below.map((v) => v.z)) - pelvis.z;
      });
      expect(Math.min(...shins), skeleton).toBeCloseTo(PERSON_MEASURES[skeleton].shinsAheadOfHips, 2);
    }
  });

  it('sit down, sit and stand up from one spot; walk in place', async () => {
    const people = await loadAll();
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

describe('the table clips (#1203)', () => {
  /** A body at 1.75 m in a group at `place`, posed at `time` in `clip`: the world positions of the bones that show a cut. */
  function placed(body: PersonBody, clip: string, time: number | 'end', place: { x: number; z: number; yaw: number }) {
    const group = new THREE.Group();
    group.position.set(place.x, 0, place.z);
    group.rotation.y = place.yaw;
    const person = clonePerson(body);
    person.scale.setScalar(1.75 / body.height);
    group.add(person);
    const mixer = new THREE.AnimationMixer(person);
    const source = findClip(body, clip)!;
    const action = mixer.clipAction(source);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    mixer.setTime(time === 'end' ? source.duration - 1e-4 : time);
    group.updateMatrixWorld(true);
    const at = (name: string) => person.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
    return ['Bip01_Pelvis', 'Bip01_Head', 'Bip01_L_Hand', 'Bip01_R_Hand', 'Bip01_L_Toe0', 'Bip01_R_Toe0', 'Bip01_L_Calf', 'Bip01_R_Calf'].map(at);
  }

  it('cut seamlessly: the group moves to where the body already is, every body, both skeletons', async () => {
    const people = await loadAll();
    for (const body of people.bodies) {
      const frames = tableSitFrames(body)!;
      expect(frames, body.name).not.toBeNull();
      const hips = { x: 0.4, z: -0.3 };
      const places = tableSitPlaces(hips, 0.7, 1.75 / body.height, frames);
      const gap = (a: THREE.Vector3[], b: THREE.Vector3[]) => Math.max(...a.map((point, i) => point.distanceTo(b[i]!)));
      const landed = placed(body, PEOPLE_CLIPS.sitDownTable, 'end', places.start);
      expect(gap(landed, placed(body, PEOPLE_CLIPS.sitTable, 0, places.seated)), body.name).toBeLessThan(0.01);
      // The hips on the seat's hips.
      expect(Math.hypot(landed[0]!.x - hips.x, landed[0]!.z - hips.z), body.name).toBeLessThan(0.005);
      // The stand-up starts where the seated loop does, and ends in the idle's first pose.
      expect(gap(placed(body, PEOPLE_CLIPS.sitTable, 0, places.seated), placed(body, PEOPLE_CLIPS.standUpTable, 0, places.seated)), body.name).toBeLessThan(0.01);
      const up = placed(body, PEOPLE_CLIPS.standUpTable, 'end', places.seated);
      expect(gap(up, placed(body, PEOPLE_CLIPS.idle, 0, places.exit)), body.name).toBeLessThan(0.01);
      // The sit-down starts in the idle's first pose too: the walker turns to it standing.
      expect(gap(placed(body, PEOPLE_CLIPS.idle, 0, places.start), placed(body, PEOPLE_CLIPS.sitDownTable, 0, places.start)), body.name).toBeLessThan(0.01);
      // Where it stands to sit down and where it stands up, as lib/person-measures says (to 1 cm at 1.75 m).
      const sitter = (place: { x: number; z: number }) => {
        const dx = place.x - hips.x;
        const dz = place.z - hips.z;
        return { left: dx * Math.cos(0.7) - dz * Math.sin(0.7), forward: dx * Math.sin(0.7) + dz * Math.cos(0.7) };
      };
      const measures = PERSON_MEASURES[body.skeleton];
      expect(-sitter(places.start).left, body.name).toBeCloseTo(measures.tableInRight, 2);
      expect(sitter(places.start).forward, body.name).toBeCloseTo(measures.tableInForward, 2);
      expect(sitter(places.exit).left, body.name).toBeCloseTo(measures.tableOutLeft, 2);
      expect(sitter(places.exit).forward, body.name).toBeCloseTo(measures.tableOutForward, 2);
      // A quarter turn in, a quarter turn out.
      expect(frames.turnIn, body.name).toBeCloseTo(-Math.PI / 2, 2);
      expect(frames.turnOut, body.name).toBeCloseTo(Math.PI / 2, 2);
    }
  });
});

describe('buildPerson', () => {
  it('draws the procedural figure until the model has loaded', () => {
    const group = buildPerson({ THREE, item: adult, hasCollision: false, baseColor: adult.color, opacity: 1 });
    expect(skinnedMeshes(group)).toHaveLength(0);
  });

  it('draws the procedural figure in the same colours whatever the item colour: a person has no colour to pick', () => {
    const colours = (color: string) => {
      const found: number[] = [];
      buildPerson({ THREE, item: { ...adult, color }, hasCollision: false, baseColor: color, opacity: 1 }).traverse((node) => {
        const material = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (material?.color) found.push(material.color.getHex());
      });
      return found.sort();
    };
    expect(colours('#ff0000')).toEqual(colours('#00ff00'));
  });

  it("draws the body the id's hash picks; before the second file, the first body on its skeleton", async () => {
    // An id whose hash picks a body of the second file.
    const id = Array.from({ length: 64 }, (_, n) => `p${n}`).find((candidate) => hashSeed(candidate) % PERSON_BODIES.length === 4)!;
    const item = { ...adult, id };
    const bodyOf = (group: THREE.Object3D) => {
      const names = new Set(skinnedMeshes(group).map((mesh) => (mesh.geometry as THREE.BufferGeometry).uuid));
      return (people: PeopleModel) => people.bodies.find((body) => skinnedMeshes(body.scene).some((mesh) => names.has(mesh.geometry.uuid)))?.name;
    };
    const first = await loadAsset();
    setPeopleModelForTests(first, false);
    const early = buildPerson({ THREE, item, hasCollision: false, baseColor: adult.color, opacity: 1 });
    expect(bodyOf(early)(first)).toBe('female');
    const all = await loadAll();
    setPeopleModelForTests(all);
    const late = buildPerson({ THREE, item, hasCollision: false, baseColor: adult.color, opacity: 1 });
    expect(bodyOf(late)(all)).toBe('female3');
    disposeObject(early);
    disposeObject(late);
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

describe('placedPose (#1194)', () => {
  it('poses most placed people in the idle, the rest in a few still moments, any body in any pose', () => {
    const counts = new Map<string, number>();
    // With two bodies (people-rb.glb) or three (with the second file), every body meets every pose.
    const byBody = new Set<string>();
    for (let seed = 0; seed < 4000; seed++) {
      const pose = placedPose(seed);
      expect(pose.at).toBeGreaterThanOrEqual(0);
      expect(pose.at).toBeLessThan(1);
      counts.set(pose.clip, (counts.get(pose.clip) ?? 0) + 1);
      byBody.add(`of 2: ${seed % 2} ${pose.clip}`);
      byBody.add(`of 3: ${seed % 3} ${pose.clip}`);
    }
    expect([...counts.keys()].sort()).toEqual([PEOPLE_CLIPS.idle, PEOPLE_CLIPS.idleLook, PEOPLE_CLIPS.listen, PEOPLE_CLIPS.phoneText, PEOPLE_CLIPS.talk].sort());
    expect(counts.get(PEOPLE_CLIPS.idle)! / 4000).toBeGreaterThan(0.3);
    expect(byBody.size).toBe(counts.size * 5);
  });
});
