import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it } from 'vitest';
import { disposeObject } from './builder-utils';
import { buildPerson } from './builders/builders-people';
import {
  PEOPLE_CLIPS,
  type PeopleModel,
  clonePerson,
  findClip,
  pickBody,
  prepareRealisticPeople,
  setPeopleModelForTests,
} from './people-model';
import { lookForSeed } from './people-outfits';
import type { FurnitureItem } from '../lib/types';

/**
 * people-rb.glb without its images: Node has no image decoder, and
 * GLTFLoader would wait on them for ever. Everything else is the file as
 * shipped.
 */
function withoutImages(bytes: Buffer): ArrayBuffer {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))) as {
    images?: unknown;
    textures?: unknown;
    extensionsUsed?: string[];
    extensionsRequired?: string[];
    materials?: Array<{ pbrMetallicRoughness?: { baseColorTexture?: unknown } }>;
  };
  delete json.images;
  delete json.textures;
  for (const material of json.materials ?? []) delete material.pbrMetallicRoughness?.baseColorTexture;
  const drop = (list?: string[]) => list?.filter((name) => name !== 'EXT_texture_webp');
  if (json.extensionsUsed) json.extensionsUsed = drop(json.extensionsUsed) ?? [];
  if (json.extensionsRequired) json.extensionsRequired = drop(json.extensionsRequired) ?? [];
  let text = JSON.stringify(json);
  while (text.length % 4 !== 0) text += ' ';
  const head = new TextEncoder().encode(text);
  const binary = bytes.subarray(20 + jsonLength);
  const out = new Uint8Array(20 + head.length + binary.length);
  const outView = new DataView(out.buffer);
  out.set(bytes.subarray(0, 12));
  outView.setUint32(8, out.length, true);
  outView.setUint32(12, head.length, true);
  outView.setUint32(16, 0x4e4f534a, true);
  out.set(head, 20);
  out.set(binary, 20 + head.length);
  return out.buffer;
}

async function loadAsset(): Promise<PeopleModel> {
  const bytes = readFileSync(fileURLToPath(new URL('../assets/people-rb.glb', import.meta.url)));
  const gltf = await new GLTFLoader().parseAsync(withoutImages(bytes), '');
  return prepareRealisticPeople(THREE, gltf.scenes, gltf.animations, cloneSkinned);
}

const skinnedMeshes = (root: THREE.Object3D) => {
  const found: THREE.SkinnedMesh[] = [];
  root.traverse((node) => {
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) found.push(node as THREE.SkinnedMesh);
  });
  return found;
};

afterEach(() => setPeopleModelForTests(null));

describe('people-rb.glb', () => {
  it('ships a woman and a man, each with every clip the app plays', async () => {
    const people = await loadAsset();
    expect(people.style).toBe('realistic');
    expect(people.bodies).toHaveLength(2);
    for (const body of people.bodies ?? []) {
      expect(skinnedMeshes(body.scene).length).toBeGreaterThan(0);
      // The seated talk has no Rocketbox take: the sitting idle stands in.
      for (const name of Object.values(PEOPLE_CLIPS)) {
        if (name === PEOPLE_CLIPS.sitTalk) continue;
        expect(findClip(body, name), `${body.scene.name} ${name}`).not.toBeNull();
      }
      expect(body.height).toBeGreaterThan(1.6);
      expect(body.height).toBeLessThan(1.9);
    }
  });

  it('carries no face shapes', async () => {
    const people = await loadAsset();
    for (const body of people.bodies ?? []) {
      for (const mesh of skinnedMeshes(body.scene)) expect(mesh.geometry.morphAttributes.position).toBeUndefined();
    }
  });
});

describe('the realistic people', () => {
  it('alternate the woman and the man', async () => {
    const people = await loadAsset();
    expect(pickBody(people, 0).scene.name).toBe('female');
    expect(pickBody(people, 1).scene.name).toBe('male');
    expect(pickBody(people, 2).scene.name).toBe('female');
  });

  it('share the body geometry, own skeleton and materials; disposing one leaves the body intact', async () => {
    const people = await loadAsset();
    const body = pickBody(people, 1);
    const sources = skinnedMeshes(body.scene);
    const person = clonePerson(THREE, body, lookForSeed(3), { opacity: 0.5, collision: true });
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
    const source = sources[0]!.material as THREE.MeshStandardMaterial;
    expect(source.opacity).toBe(1);
  });

  it('sit with the hips behind the feet, the walk in place', async () => {
    const people = await loadAsset();
    for (const body of people.bodies ?? []) {
      const person = clonePerson(THREE, body, lookForSeed(0));
      person.scale.setScalar(1.75 / body.height);
      const mixer = new THREE.AnimationMixer(person);
      const pelvisAt = (name: string, time: number) => {
        mixer.stopAllAction();
        const action = mixer.clipAction(findClip(body, name)!);
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
        mixer.setTime(time);
        person.updateMatrixWorld(true);
        let pelvis: THREE.Object3D | undefined;
        person.traverse((node) => {
          if (!pelvis && node.name.startsWith('Bip01_Pelvis')) pelvis = node;
        });
        return pelvis!.getWorldPosition(new THREE.Vector3());
      };
      const seated = pelvisAt(PEOPLE_CLIPS.sitIdle, 1);
      expect(-seated.z).toBeCloseTo(body.sitHipBack, 1);
      // The sitting idle and the stand-up start where the sit-down ends.
      const down = findClip(body, PEOPLE_CLIPS.sitDown)!;
      const landed = pelvisAt(PEOPLE_CLIPS.sitDown, down.duration - 0.01);
      expect(landed.distanceTo(pelvisAt(PEOPLE_CLIPS.standUp, 0))).toBeLessThan(0.02);
      expect(landed.distanceTo(seated)).toBeLessThan(0.03);
      const walk = findClip(body, PEOPLE_CLIPS.walk)!;
      expect(Math.abs(pelvisAt(PEOPLE_CLIPS.walk, walk.duration - 0.01).z)).toBeLessThan(0.1);
    }
  });
});

describe('buildPerson in the realistic style', () => {
  it('draws the body the id picks, sized to the item', async () => {
    const people = await loadAsset();
    setPeopleModelForTests(people);
    const item = { id: 'p1', type: 'person', name: 'Adult', width: 0.5, depth: 0.3, height: 1.6, color: '#8FA3BF', position: { x: 0, z: 0 } } as FurnitureItem;
    const group = buildPerson({ THREE, item, hasCollision: false, baseColor: item.color, opacity: 1 });
    expect(skinnedMeshes(group).length).toBeGreaterThan(0);
    const box = new THREE.Box3().setFromObject(group, true);
    expect(box.max.y).toBeGreaterThan(1.5);
    expect(box.max.y).toBeLessThan(1.7);
  });
});
