import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { EXPRESSION_FACES } from '../lib/npc-expression';
import { buildNpcNav } from '../lib/npc-path';
import { type PeopleModel, preparePeopleModel } from '../three/people-model';
import { type NpcState, createNpc, settleExpressions, stepNpcs } from './use-npcs';
import type { StoreyWalkers } from './use-npcs';

// #1209: the walkers' faces show how they feel.
const FRAME = 1 / 30;
let people: PeopleModel;

beforeAll(async () => {
  const gltf = await new GLTFLoader().parseAsync(peopleGlbWithoutImages(), '');
  people = preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
});

const nav = buildNpcNav({ items: [], interiorWalls: [], keepOut: [], roomWidth: 8, roomDepth: 8 })!;

/** The person's head weight of a shape. */
function weight(npc: NpcState, shape: string): number {
  let found = Number.NaN;
  (npc.anim!.mixer.getRoot() as THREE.Object3D).traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh && mesh.morphTargetDictionary && Number.isNaN(found)) found = mesh.morphTargetInfluences![mesh.morphTargetDictionary[shape]!]!;
  });
  return found;
}

function walker(): NpcState {
  const npc = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, people, []);
  npc.needs = { hunger: 1, energy: 1, fun: 1, hygiene: 1 };
  return npc;
}

const zero = () => 0;

describe('walker expressions (#1209)', () => {
  it('a content walker by day wears none', () => {
    const npc = walker();
    for (let i = 0; i < 30; i++) stepNpcs([npc], FRAME, nav, 0, zero, undefined, null, undefined, 14);
    expect(npc.expression?.now).toBe('content');
    expect(weight(npc, 'smile')).toBe(0);
    expect(weight(npc, 'frown')).toBe(0);
  });

  it('late at night it looks tired: its eyelids hang', () => {
    const npc = walker();
    for (let i = 0; i < 90; i++) stepNpcs([npc], FRAME, nav, 0, zero, undefined, null, undefined, 23);
    expect(npc.expression?.now).toBe('tired');
    expect(npc.face!.pose.blink).toBeGreaterThanOrEqual(EXPRESSION_FACES.tired.lids * 0.9);
  });

  it('a need nothing meets makes it unhappy, eased onto the face', () => {
    const npc = walker();
    npc.needs.hunger = 0.05;
    npc.stranded = 0b1111;
    stepNpcs([npc], FRAME, nav, 0, zero, undefined, null, undefined, 14);
    expect(npc.expression?.now).toBe('unhappy');
    const early = weight(npc, 'frown');
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(EXPRESSION_FACES.unhappy.frown);
    for (let i = 0; i < 120; i++) stepNpcs([npc], FRAME, nav, 0, zero, undefined, null, undefined, 14);
    expect(weight(npc, 'frown')).toBeCloseTo(EXPRESSION_FACES.unhappy.frown, 2);
  });

  it('under reduced motion the face shows its expression at once, and still', () => {
    const npc = walker();
    const storeys = new Map([['f', { npcs: [npc] } as unknown as StoreyWalkers]]);
    expect(settleExpressions(storeys, 23)).toBe(true);
    expect(npc.expression?.now).toBe('tired');
    expect(npc.face!.pose.blink).toBe(EXPRESSION_FACES.tired.lids);
    // Nothing moves on its own: settling again changes nothing.
    expect(settleExpressions(storeys, 23)).toBe(false);
    npc.needs.fun = 0;
    npc.stranded = 0b1111;
    expect(settleExpressions(storeys, 23)).toBe(true);
    expect(weight(npc, 'frown')).toBeCloseTo(EXPRESSION_FACES.unhappy.frown);
  });
});
