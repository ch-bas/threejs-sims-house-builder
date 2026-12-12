import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { buildNpcNav } from '../lib/npc-path';
import { type PeopleModel, addSkeletonClips, pickBody, preparePeopleModel } from '../three/people-model';
import { type NpcState, createNpc, redressNpc, redressWalkers, stepNpcs } from './use-npcs';

// #1211: walkers dressed with the first file's two bodies, then given their own in place.
const FRAME = 1 / 30;

let first: PeopleModel;
let full: PeopleModel;

beforeAll(async () => {
  const parse = (file: 'people-rb.glb' | 'people-rb-more.glb' | 'people-rb-clips.glb') => new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
  const one = await parse('people-rb.glb');
  first = preparePeopleModel(THREE, one.scenes, one.animations, cloneSkinned);
  const more = await parse('people-rb-more.glb');
  const clips = await parse('people-rb-clips.glb');
  full = addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, first), clips.animations);
});

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nav = buildNpcNav({ items: [], interiorWalls: [], keepOut: [], roomWidth: 8, roomDepth: 8 })!;

function person(npc: NpcState): THREE.Object3D {
  return npc.anim!.mixer.getRoot() as THREE.Object3D;
}

function pelvis(npc: NpcState): THREE.Vector3 {
  npc.group.updateMatrixWorld(true);
  return person(npc).getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3());
}

/** A walker of the house's third seed (a body of the second file), walked a while on the first file's body. */
function walked(): { npc: NpcState; scene: THREE.Scene } {
  const scene = new THREE.Scene();
  const npc = createNpc(THREE, scene, nav, 0, 0, 2, first, []);
  const random = seeded(7);
  for (let i = 0; i < 40; i++) stepNpcs([npc], FRAME, nav, 0, random);
  return { npc, scene };
}

describe('walkers dressed from the first file (#1211)', () => {
  it('wear the first body on their skeleton, then their own, in place', () => {
    const { npc } = walked();
    const own = pickBody(full, 2);
    expect(npc.anim!.bodyName).toBe(pickBody(first, 2).name);
    expect(npc.anim!.bodyName).not.toBe(own.name);
    // Past any fade the walk started with.
    npc.anim!.fadeEnds = npc.anim!.mixer.time - 1;
    const group = npc.group;
    const old = person(npc);
    const at = { ...npc.position };
    const { mode, needs } = npc;
    const current = npc.anim!.current;
    const clip = current.getClip().name;
    const { time } = current;
    const hips = pelvis(npc);

    expect(redressNpc(THREE, npc, full)).toBe('dressed');
    expect(npc.group).toBe(group);
    expect(npc.position).toEqual(at);
    expect(npc.mode).toBe(mode);
    expect(npc.needs).toBe(needs);
    expect(npc.anim!.bodyName).toBe(own.name);
    expect(old.parent).toBeNull();
    expect(person(npc).parent).toBe(group);
    expect(group.children).toContain(person(npc));
    // The same clip at the same moment: the hips stand where they stood.
    expect(npc.anim!.current.getClip().name).toBe(clip);
    expect(npc.anim!.current.time).toBeCloseTo(time, 6);
    expect(npc.anim!.current.isRunning()).toBe(true);
    expect(pelvis(npc).distanceTo(hips)).toBeLessThan(0.01);
    // It walks on.
    let shadowed = false;
    person(npc).traverse((node) => {
      if (node.castShadow) shadowed = true;
    });
    expect(shadowed).toBe(false);
    stepNpcs([npc], FRAME, nav, 0, seeded(3));
    expect(npc.anim!.current.time).not.toBe(time);
    // Once only.
    expect(redressNpc(THREE, npc, full)).toBe('same');
  });

  it('waits for a cross-fade to end, unless it has to now, then lands it', () => {
    const { npc } = walked();
    const anim = npc.anim!;
    anim.fadeEnds = anim.mixer.time + 0.2;
    expect(redressNpc(THREE, npc, full)).toBe('later');
    const current = anim.current.getClip().name;
    expect(redressNpc(THREE, npc, full, true)).toBe('dressed');
    const enabled: string[] = [];
    for (const action of [anim.walk, ...anim.stand, ...Object.values(anim.extra ?? {})]) if (action.enabled && action.isScheduled()) enabled.push(action.getClip().name);
    expect(enabled).toEqual([current]);
  });

  it('keeps a walker whose body is in the first file as it is', () => {
    const scene = new THREE.Scene();
    const npc = createNpc(THREE, scene, nav, 0, 0, 1, first, []);
    const old = person(npc);
    expect(redressNpc(THREE, npc, full)).toBe('same');
    expect(person(npc)).toBe(old);
  });
});

describe('the swap spread over steps (#1211 review)', () => {
  it('one walker a call, the rest on later calls; all at once under reduced motion', () => {
    const make = () => {
      const scene = new THREE.Scene();
      // Seeds 2, 3, 4, 5: bodies of the second file.
      const npcs = [2, 3, 4, 5].map((seed) => createNpc(THREE, scene, nav, 0, 0, seed, first, []));
      return { npcs, storeys: new Map([['f0', { npcs }]]) };
    };
    const own = (npc: NpcState) => npc.anim!.bodyName === pickBody(full, npc.nameSeed!).name;
    const { npcs, storeys } = make();
    const stage: { THREE: typeof THREE; redressing?: PeopleModel | null } = { THREE };
    expect(redressWalkers(stage, storeys, full, false)).toBe(true);
    expect(npcs.filter(own)).toHaveLength(1);
    expect(stage.redressing).toBe(full);
    for (let call = 0; call < 3; call++) redressWalkers(stage, storeys, full, false);
    expect(npcs.every(own)).toBe(true);
    expect(stage.redressing).toBeNull();
    const still = make();
    redressWalkers(stage, still.storeys, full, true);
    expect(still.npcs.every(own)).toBe(true);
  });
});
