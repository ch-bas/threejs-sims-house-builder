// @vitest-environment jsdom
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { EXPRESSION_FACES } from '../lib/npc-expression';
import { disposeObject, isSharedGeometry } from './builder-utils';
import { buildExportBuilding } from './building-export';
import { type PeopleModel, clonePerson, preparePeopleModel, releasePeopleGeometry, setPeopleModelForTests } from './people-model';
import { FACE_SHAPE_NAMES, findFaceShapes, poseFaceShapes, stripFaceShapes } from './person-expression';
import { sharpBodyFrom, sharpenPerson, softenPerson } from './sharp-people';

async function model(file: 'people-rb.glb' | 'people-rb-more.glb' | 'people-rb-work.glb' | 'people-rb-children.glb' = 'people-rb.glb', base: PeopleModel | null = null): Promise<PeopleModel> {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
  return preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned, base);
}

const shaped = (root: THREE.Object3D) => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && Object.keys(mesh.geometry.morphAttributes).length > 0) meshes.push(mesh);
  });
  return meshes;
};

afterEach(() => {
  setPeopleModelForTests(null);
  releasePeopleGeometry();
});

describe('the face shapes (#1209)', () => {
  it('every body keeps smile, frown and browsUp on its head, and they move it', async () => {
    const household = await model('people-rb-more.glb', await model());
    // The work clothes and the children are walkers too (#1207, #1197): the client, the delivery, a household's children.
    const work = await model('people-rb-work.glb', household);
    const children = await model('people-rb-children.glb', household);
    const all = { bodies: [...household.bodies, ...work.bodies.filter((body) => !household.bodies.includes(body)), ...children.bodies.filter((body) => !household.bodies.includes(body))] };
    expect(new Set(all.bodies.map((body) => body.name)).size).toBe(15);
    for (const body of all.bodies) {
      const meshes = shaped(body.scene);
      expect(meshes.length, body.name).toBeGreaterThan(0);
      for (const mesh of meshes) expect(Object.keys(mesh.morphTargetDictionary!).sort()).toEqual([...FACE_SHAPE_NAMES].sort());
      const head = meshes.find((mesh) => /head/.test((mesh.material as THREE.Material).name))!;
      for (const name of FACE_SHAPE_NAMES) {
        const delta = head.geometry.morphAttributes.position![head.morphTargetDictionary![name]!]!;
        let moved = 0;
        for (let i = 0; i < delta.count; i++) if (Math.hypot(delta.getX(i), delta.getY(i), delta.getZ(i)) > 0) moved++;
        // A few dozen to a few hundred vertices of the face, not the whole head.
        expect(moved, `${body.name} ${name}`).toBeGreaterThan(10);
        expect(moved, `${body.name} ${name}`).toBeLessThan(delta.count / 4);
      }
    }
  });

  it('poses a person\'s shapes, writing only on a change', async () => {
    const { bodies } = await model();
    const person = clonePerson(bodies[0]!);
    const shapes = findFaceShapes(person)!;
    expect(shapes).not.toBeNull();
    expect(poseFaceShapes(shapes, EXPRESSION_FACES.unhappy)).toBe(true);
    for (const mesh of shaped(person)) {
      expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!.frown!]).toBeCloseTo(EXPRESSION_FACES.unhappy.frown);
      expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!.smile!]).toBe(0);
    }
    expect(poseFaceShapes(shapes, EXPRESSION_FACES.unhappy)).toBe(false);
    // The body's own scene, and so every other person, stays at rest.
    for (const mesh of shaped(bodies[0]!.scene)) expect(mesh.morphTargetInfluences!.every((weight) => weight === 0)).toBe(true);
  });

  it('a person swapped to its sharp body keeps its expression, and the sharp body has the same shapes', async () => {
    const { bodies } = await model();
    const person = clonePerson(bodies[1]!);
    const shapes = findFaceShapes(person)!;
    poseFaceShapes(shapes, EXPRESSION_FACES.pleased);
    const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(`people-rb-sharp-${bodies[1]!.name}.glb`), '');
    expect(sharpenPerson(person, sharpBodyFrom(bodies[1]!.name, gltf.scene))).toBe(true);
    for (const mesh of shaped(person)) {
      expect(Object.keys(mesh.morphTargetDictionary!).sort()).toEqual([...FACE_SHAPE_NAMES].sort());
      expect(mesh.geometry.morphAttributes.position).toHaveLength(FACE_SHAPE_NAMES.length);
      expect(mesh.morphTargetInfluences![mesh.morphTargetDictionary!.smile!]).toBeCloseTo(EXPRESSION_FACES.pleased.smile);
    }
    softenPerson(person);
  });
});

describe('exports carry no face shapes (#1209)', () => {
  it('the GLB has no morph targets, and the people in the view keep theirs', async () => {
    const people = await model();
    setPeopleModelForTests(people);
    const layout = makeLayout({
      floors: [makeFloor({ items: [makeItem({ id: 'p1', type: 'person', category: 'people', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75, position: { x: 0, z: 0 } })] })],
    });
    const building = buildExportBuilding(THREE, layout);
    expect(shaped(building).length).toBeGreaterThan(0);
    expect(stripFaceShapes(building)).toBeGreaterThan(0);
    expect(shaped(building)).toEqual([]);
    building.traverse((node) => {
      const mesh = node as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) expect(isSharedGeometry(mesh.geometry)).toBe(true);
    });
    const glb = (await new GLTFExporter().parseAsync(building, { binary: true })) as ArrayBuffer;
    const length = new DataView(glb).getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length))) as { meshes: Array<{ weights?: number[]; primitives: Array<{ targets?: unknown[] }> }> };
    expect(json.meshes.some((mesh) => mesh.weights || mesh.primitives.some((primitive) => primitive.targets))).toBe(false);
    disposeObject(building);
    for (const body of people.bodies) expect(shaped(body.scene).length).toBeGreaterThan(0);
  });
});
