import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { builderFigure, wallKnock, wallStep } from '../lib/builder-visit';
import { knockClipTime, knockHits } from '../lib/delivery-visit';
import { INTERIOR_WALL_THICKNESS } from '../lib/opening-snap';
import { BUILDER_BODY, WORK_BODIES } from '../lib/person-measures';
import { PEOPLE_CLIPS, type PeopleModel, type PersonBody, clonePerson, findClip, preparePeopleModel } from './people-model';

// #1207: the builder knocks on a new wall with the take of its own rig's
// skeleton: the two skeletons' `interact` takes were recorded apart and
// don't keep time, so a body played with the other's timing would knock on nothing.

async function workModel(): Promise<PeopleModel> {
  const first = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  const base = preparePeopleModel(THREE, first.scenes, first.animations, cloneSkinned);
  const work = await new GLTFLoader().parseAsync(peopleGlbWithoutImages('people-rb-work.glb'), '');
  return preparePeopleModel(THREE, work.scenes, work.animations, cloneSkinned, base);
}

/** At the clip's `time`, scaled to 1.75 m: the right hand, and how far ahead (+z) the knuckles come. */
function handAt(body: PersonBody, time: number): { hand: THREE.Vector3; reach: number } {
  const person = clonePerson(body);
  person.scale.setScalar(1.75 / body.height);
  const mixer = new THREE.AnimationMixer(person);
  mixer.clipAction(findClip(body, PEOPLE_CLIPS.interact)!).play();
  mixer.setTime(time);
  person.updateMatrixWorld(true);
  const hand = person.getObjectByName('Bip01_R_Hand')!.getWorldPosition(new THREE.Vector3());
  let reach = Number.NEGATIVE_INFINITY;
  const v = new THREE.Vector3();
  person.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      if (v.distanceTo(hand) < 0.2) reach = Math.max(reach, v.z);
    }
  });
  return { hand, reach };
}

describe('the knock on a wall (#1207)', () => {
  it('every work body knocks with its rig skeleton\'s take: the knuckles just short of the wall, between chest and head height', async () => {
    const model = await workModel();
    for (const spec of WORK_BODIES) {
      const body = model.bodies.find((candidate) => candidate.name === spec.name)!;
      // The rig's skeleton, as the build measured it, not the name's.
      expect(body.skeleton, spec.name).toBe(spec.skeleton);
      const knock = wallKnock(body.skeleton);
      const face = wallStep(body.skeleton) - INTERIOR_WALL_THICKNESS / 2;
      for (const hit of knock.hits) {
        const { hand, reach } = handAt(body, knock.clipTime(hit));
        expect(hand.y, `${spec.name} at ${hit}`).toBeGreaterThan(1.1);
        expect(hand.y, `${spec.name} at ${hit}`).toBeLessThan(1.6);
        // The right hand, facing +z, is at -x: as far as the spot's check that it is over the wall assumes.
        expect(Math.abs(-hand.x - knock.handSide), `${spec.name} at ${hit}`).toBeLessThan(0.02);
        expect(face - reach, `${spec.name} at ${hit}`).toBeGreaterThan(0.003);
        expect(face - reach, `${spec.name} at ${hit}`).toBeLessThan(0.07);
      }
    }
  });

  it('the builder, on the female rig, would knock on nothing with the male take\'s timing', async () => {
    const model = await workModel();
    const builder = model.bodies.find((body) => body.name === BUILDER_BODY)!;
    expect(builder.skeleton).toBe('female');
    // What the scene plays: the figure's knock, from the rig.
    const figure = builderFigure(model.bodies)!;
    expect(figure.body).toBe(builder);
    for (const hit of figure.knock.hits) expect(handAt(builder, figure.knock.clipTime(hit)).hand.y).toBeGreaterThan(1.1);
    for (const hit of knockHits()) {
      // The female take's hand is down by then.
      expect(handAt(builder, knockClipTime(hit)).hand.y).toBeLessThan(1);
    }
  });
});
