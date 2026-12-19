import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { measureCpu } from '../lib/__testfixtures__/cpu-time';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { NPC_RADIUS, buildNpcNav } from '../lib/npc-path';
import { type PeopleModel, addSkeletonClips, preparePeopleModel } from '../three/people-model';
import { walkerFeet } from '../three/walker-feet';
import { type NpcState, type NpcStep, createNpc, stepNpcs } from './use-npcs';

// #1204: walkers set off, stop and turn with the library's clips, the feet held.
const FRAME = 1 / 30;
let model: PeopleModel;
let firstOnly: PeopleModel;

beforeAll(async () => {
  const parse = (file: 'people-rb.glb' | 'people-rb-more.glb' | 'people-rb-clips.glb') => new GLTFLoader().parseAsync(peopleGlbWithoutImages(file), '');
  const one = await parse('people-rb.glb');
  firstOnly = preparePeopleModel(THREE, one.scenes, one.animations, cloneSkinned);
  const more = await parse('people-rb-more.glb');
  const clips = await parse('people-rb-clips.glb');
  model = addSkeletonClips(preparePeopleModel(THREE, more.scenes, more.animations, cloneSkinned, firstOnly), clips.animations);
});

afterEach(() => vi.restoreAllMocks());

/** A repeatable random (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nav = buildNpcNav({ items: [], interiorWalls: [], keepOut: [], roomWidth: 9, roomDepth: 7 })!;

type Point = 'Lheel' | 'Lball' | 'Rheel' | 'Rball';
const BONES: Record<Point, string> = { Lheel: 'Bip01_L_Foot', Lball: 'Bip01_L_Toe0', Rheel: 'Bip01_R_Foot', Rball: 'Bip01_R_Toe0' };

/**
 * The feet of one walker over its frames, and the worst drift of a
 * standing foot while a step played or its feet were still held: a foot's
 * ball counts while within 2 cm of the floor, else its heel (the ankle)
 * while within 2 cm of its lowest standing height (three/walker-feet.test.ts).
 */
class FeetLog {
  private spans = new Map<string, { x: number; z: number }>();
  worst = 0;
  where = '';
  t = 0;
  private person: THREE.Object3D;
  private readonly at = new THREE.Vector3();
  constructor(private npc: NpcState) {
    this.person = npc.anim!.mixer.getRoot() as THREE.Object3D;
  }
  frame(): void {
    this.t += FRAME;
    const npc = this.npc;
    const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
    if (person !== this.person) {
      this.person = person;
      this.spans.clear();
    }
    npc.group.updateMatrixWorld(true);
    // While a step plays or the strides before a stop are fitted (after it, the walk's own feet, measured apart).
    const stepping = Boolean(npc.step) || npc.approach !== undefined;
    for (const side of ['L', 'R'] as const) {
      const ball = person.getObjectByName(BONES[`${side}ball`])!.getWorldPosition(new THREE.Vector3());
      const heel = person.getObjectByName(BONES[`${side}heel`])!.getWorldPosition(this.at);
      const point = ball.y < 0.02 ? ball : heel.y < 0.12 ? heel : null;
      const key = `${side}${point === ball ? 'ball' : 'heel'}`;
      if (!point || !stepping) {
        this.spans.delete(`${side}ball`);
        this.spans.delete(`${side}heel`);
        continue;
      }
      this.spans.delete(point === ball ? `${side}heel` : `${side}ball`);
      const start = this.spans.get(key);
      if (!start) this.spans.set(key, { x: point.x, z: point.z });
      else {
        const d = Math.hypot(point.x - start.x, point.z - start.z);
        if (d > this.worst) this.where = `${key} t${this.t.toFixed(2)} ${npc.mode} ${npc.step?.kind ?? '-'} appr ${npc.approach ?? '-'} held ${npc.feetHeld} cur ${npc.anim!.current.getClip().name} y${point.y.toFixed(3)}`;
        this.worst = Math.max(this.worst, d);
      }
    }
  }
}

describe('walkers start, stop and turn with the library clips (#1204)', () => {
  it('set off, stop on the spot and turn with them, the feet held, both skeletons', () => {
    for (const seed of [0, 1]) {
      const random = seeded(7 + seed);
      // createNpc's own picks (speed, facing, the walk's phase) too.
      vi.spyOn(Math, 'random').mockImplementation(seeded(70 + seed));
      const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, seed, model, [], null);
      expect(npc.anim!.steps).toBeTruthy();
      const log = new FeetLog(npc);
      const kinds = new Set<string>();
      let stopsEnded = 0;
      let offSpot = 0;
      let wasStop = false;
      for (let t = 0; t < 90; t += FRAME) {
        // Where the route ends: the stop is fitted to that point.
        const last = npc.pathLength - 1;
        const goal = last >= 0 ? { x: npc.path[last * 2]!, z: npc.path[last * 2 + 1]! } : { x: npc.goal.x, z: npc.goal.z };
        stepNpcs([npc], FRAME, nav, 0, random);
        log.frame();
        if (npc.step) kinds.add(npc.step.kind);
        const isStop = npc.step?.kind === 'stop';
        if (wasStop && !isStop && npc.mode === 'pause') {
          stopsEnded += 1;
          offSpot = Math.max(offSpot, Math.hypot(npc.position.x - goal.x, npc.position.z - goal.z));
        }
        wasStop = isStop;
      }
      expect([...kinds].sort(), `seed ${seed}`).toEqual(['start', 'stop', 'turn']);
      expect(stopsEnded).toBeGreaterThan(0);
      // On the spot it was going to: the stop's steps were fitted to it, and it plays out its whole travel.
      expect(offSpot, `seed ${seed}`).toBeLessThan(0.03);
      if (process.env.SLIDES) appendFileSync(process.env.SLIDES, `WALKERS seed ${seed} ${(log.worst * 100).toFixed(1)} cm ${log.where}; stops ${stopsEnded}, furthest off the spot ${(offSpot * 100).toFixed(1)} cm\n`);
      expect(log.worst, `seed ${seed} ${log.where}`).toBeLessThan(0.03);
    }
  });

  it('turns round the furniture beside it, never into it', () => {
    // A bookshelf 1 m by 0.5 m on the middle of the floor; the walker stands 3 cm clear of it.
    const shelf = makeItem({ id: 'shelf', type: 'bookshelf', name: 'Bookshelf', width: 1, depth: 0.5, height: 1.8, position: { x: 0, z: 0 } });
    const beside = buildNpcNav({ items: [shelf], interiorWalls: [], keepOut: [], roomWidth: 9, roomDepth: 7 })!;
    const clear = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - 0.5), Math.max(0, Math.abs(z) - 0.25));
    let turns = 0;
    for (const side of [1, -1]) {
      for (const facing of [0, Math.PI]) {
        for (const turn of [Math.PI / 2, -Math.PI / 2]) {
          vi.spyOn(Math, 'random').mockImplementation(seeded(3));
          const npc: NpcState = createNpc(THREE, new THREE.Scene(), beside, 0, 0, 0, model, [], null);
          npc.position.x = side * (0.5 + NPC_RADIUS + 0.03);
          npc.position.z = 0;
          npc.group.position.set(npc.position.x, 0, 0);
          npc.group.rotation.y = facing;
          npc.mode = 'pause';
          npc.pause = 10;
          npc.step = null as NpcStep | null;
          npc.standHeading = facing + turn;
          let worst = Number.POSITIVE_INFINITY;
          const random = seeded(4);
          for (let t = 0; t < 3; t += FRAME) {
            stepNpcs([npc], FRAME, beside, 0, random);
            if (npc.step?.kind === 'turn') turns += 1;
            worst = Math.min(worst, clear(npc.position.x, npc.position.z));
          }
          expect(worst, `side ${side} facing ${facing} turn ${turn}`).toBeGreaterThan(NPC_RADIUS - 0.005);
        }
      }
    }
    expect(turns).toBeGreaterThan(0);
  });

  it('lets the feet go when the walker is moved at once (a new storey, a respawn)', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(5));
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, model, [], null);
    const feet = walkerFeet(npc.anim!.mixer.getRoot() as THREE.Object3D)!;
    const random = seeded(9);
    const pinned = () => feet.anchors.filter((anchor) => anchor.on !== 0);
    let t = 0;
    // Until a step holds a foot.
    while (t < 60 && !(npc.step && pinned().length)) {
      stepNpcs([npc], FRAME, nav, 0, random);
      t += FRAME;
    }
    expect(pinned().length).toBeGreaterThan(0);
    npc.position.x += npc.position.x > 0 ? -1 : 1;
    npc.group.position.x = npc.position.x;
    stepNpcs([npc], FRAME, nav, 0, random);
    // Nothing still pinned back where it stood: every held foot is under the walker.
    for (const anchor of pinned()) expect(Math.hypot(anchor.pinX - npc.group.position.x, anchor.pinZ - npc.group.position.z)).toBeLessThan(0.5);
  });

  it('keeps to the old fade without the clips file', () => {
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, firstOnly, [], null);
    expect(npc.anim!.steps).toBeFalsy();
    const random = seeded(3);
    for (let t = 0; t < 20; t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random);
      expect(npc.step ?? null).toBeNull();
      expect(npc.approach).toBeUndefined();
    }
  });

  it('eight walkers step in well under a phone frame budget', () => {
    const scene = new THREE.Scene();
    const npcs: NpcState[] = [];
    for (let i = 0; i < 8; i++) npcs.push(createNpc(THREE, scene, nav, 0, 0, i, model, npcs, null));
    const random = seeded(11);
    // Warm up, then 30 s of steps at the frame budget's 30 a second.
    for (let t = 0; t < 2; t += FRAME) stepNpcs(npcs, FRAME, nav, 0, random);
    let held = 0;
    let stepping = 0;
    const frames = 900;
    const { cpuMs } = measureCpu(() => {
      for (let i = 0; i < frames; i++) {
        stepNpcs(npcs, FRAME, nav, 0, random);
        held += npcs.filter((npc) => npc.feetHeld).length;
        stepping += npcs.filter((npc) => npc.step).length;
      }
    });
    // Steps were played and feet held along the way.
    expect(stepping / frames).toBeGreaterThan(0.3);
    expect(held / frames).toBeGreaterThan(0.3);
    // A phone runs this about five times slower than a desktop: 8 walkers
    // stay under a tenth of the 33 ms a step has at 30 steps a second.
    if (process.env.SLIDES) appendFileSync(process.env.SLIDES, `CPU ${(cpuMs / frames).toFixed(3)} ms a step for 8 walkers, feet held ${(held / frames).toFixed(2)} of them on average\n`);
    expect((cpuMs / frames) * 5, `${(cpuMs / frames).toFixed(3)} ms a step`).toBeLessThan(3.3);
  }, 30_000);
});
