import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { peopleGlbWithoutImages } from '../lib/__testfixtures__/people-glb';
import { buildNpcNav, isFreeAt, seatGround } from '../lib/npc-path';
import { findNpcSeats } from '../lib/npc-seats';
import { type PeopleModel, addSkeletonClips, preparePeopleModel } from '../three/people-model';
import { type NpcState, createNpc, planSeat, stepNpcs } from './use-npcs';
import type { FurnitureItem } from '../lib/types';

// #1203: sitting down at a table from the side, and getting up, with the table clips.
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

function item(id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0, height = 0.75): FurnitureItem {
  return { id, type, name: type, width, depth, height, color: '#000', icon: '', position: { x, z }, rotation };
}

// A table with a chair at its long side by an end, facing it (-z), out a hand's breadth: its right (+x) along the table, its left past the end.
const table = item('table', 'dining-table', 0, 0, 1.4, 0.8);
const chair = item('chair', 'dining-chair', -0.7, 0.4 + 0.225 + 0.05, 0.45, 0.45, Math.PI, 0.9);
const other = item('other', 'dining-chair', -0.7, -0.4 - 0.225, 0.45, 0.45, 0, 0.9);
const items = [table, chair, other];
const nav = buildNpcNav({ items, interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
const seats = new Map(findNpcSeats(items, seatGround(nav)).map((seat) => [seat.key, seat]));
const seat = [...seats.values()].find((one) => one.itemId === 'chair')!;
// Pulled up to the table, it is a meal seat; heading for it here as for a meal.
const { mealOnly: _meal, ...toEat } = seat;
const plan = new Map([[seat.key, toEat]]);

function inside(box: FurnitureItem, x: number, z: number, margin = 0): boolean {
  const r = box.rotation ?? 0;
  const dx = x - box.position!.x;
  const dz = z - box.position!.z;
  const u = dx * Math.cos(r) - dz * Math.sin(r);
  const v = dx * Math.sin(r) + dz * Math.cos(r);
  return Math.abs(u) < box.width / 2 + margin && Math.abs(v) < box.depth / 2 + margin;
}

describe('sitting down at a table from the side (#1203)', () => {
  it('the chair has the side way in and out', () => {
    expect(seat.tableIn).toBeDefined();
    // Walked to from free floor behind the stand points: right of the chair, and left.
    expect(seat.tableIn!.x).toBeGreaterThan(seat.x + 0.5);
    expect(seat.tableIn!.z).toBeGreaterThan(seat.z - 0.06);
    expect(seat.tableOut!.x).toBeLessThan(seat.x - 0.3);
  });

  it('sits on the seat and gets up beside it: no jump at the cuts, through nothing, both skeletons', () => {
    for (const seed of [0, 1, 2, 3, 4]) {
      // createNpc's own picks (the walk's phase, spawn, heading, speed, needs and route) too.
      vi.spyOn(Math, 'random').mockImplementation(seeded(5 + seed));
      const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, seed, model, [], null);
      // Coming from the far side of the room.
      npc.position.x = 2;
      npc.position.z = 2;
      npc.group.position.set(2, 0, 2);
      expect(planSeat(npc, nav, plan, () => 0.5)).toBe(true);
      expect(npc.tableWay).toBe(true);
      const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
      const bone = (name: string) => person.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
      const watch = ['Bip01_Pelvis', 'Bip01_Head', 'Bip01_L_Hand', 'Bip01_R_Hand', 'Bip01_L_Toe0', 'Bip01_R_Toe0', 'Bip01_L_Calf', 'Bip01_R_Calf'];
      let last: THREE.Vector3[] | null = null;
      let jump = 0;
      let cutJump = 0;
      let lastMode = npc.mode;
      const modes = new Set<string>();
      const track = () => {
        npc.group.updateMatrixWorld(true);
        const now = watch.map(bone);
        // The hips and the head move at most a walking step a frame (30 a
        // second): a pop at a cut would be more. The walk away sets the
        // limit, not a cut: at the top speed (1.1 m/s) the head moves
        // 0.0457 m a frame (#1309), a broken cut 0.4 m and more.
        if (last && (npc.mode === 'sitDown' || npc.mode === 'seated' || npc.mode === 'standUp' || npc.mode === 'leaveSeat')) {
          const moved = Math.max(now[0]!.distanceTo(last[0]!), now[1]!.distanceTo(last[1]!));
          jump = Math.max(jump, moved);
          // The frames where the mode changes (turn to sitDown, sitDown to
          // seated, seated to standUp, standUp to leaveSeat) get their own,
          // tighter limit below: the walk would hide a small slip there.
          if (npc.mode !== lastMode) cutJump = Math.max(cutJump, moved);
        }
        last = now;
        lastMode = npc.mode;
        modes.add(npc.mode);
        // The hips, the head and the hands never in the table (over it they
        // may lean, the legs go under it), nothing in the other chair.
        for (const point of now.slice(0, 4)) {
          expect(inside(table, point.x, point.z) && point.y < table.height! - 0.02, `${npc.mode} ${point.x} ${point.z} ${point.y}`).toBe(false);
        }
        // The knees go under the top, never through it.
        for (const point of now.slice(6)) expect(inside(table, point.x, point.z) && point.y > table.height! - 0.12, npc.mode).toBe(false);
        for (const point of now) expect(inside(other, point.x, point.z), npc.mode).toBe(false);
      };
      for (let t = 0; t < 30 && npc.mode !== 'seated'; t += FRAME) {
        stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
        track();
      }
      expect(npc.mode).toBe('seated');
      // The hips on the seat.
      const hips = bone('Bip01_Pelvis');
      expect(Math.hypot(hips.x - seat.x, hips.z - seat.z)).toBeLessThan(0.03);
      // Facing the table.
      expect(Math.abs(Math.sin((npc.group.rotation.y - seat.rotation) / 2))).toBeLessThan(1e-6);
      for (let t = 0; t < 1; t += FRAME) {
        stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
        track();
      }
      npc.pause = 0;
      stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
      track();
      expect(npc.anim!.current).toBe(npc.anim!.extra!.standUpTable);
      for (let t = 0; t < 10 && npc.seat; t += FRAME) {
        stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
        track();
      }
      expect(npc.seat).toBeNull();
      // Up to the sitter's left (-x, the chair facing -z), clear of the chair.
      expect(npc.position.x).toBeLessThan(seat.x - 0.3);
      expect(inside(chair, npc.position.x, npc.position.z)).toBe(false);
      expect(jump, `seed ${seed}`).toBeLessThan(0.05);
      // At a cut the two clips meet in the same pose: 0.0115 m at most over
      // 3000 seeds. 0.02 leaves that most of its size again in room and is
      // well under the smallest slip seen, a cut without its yaw (0.034 m).
      expect(cutJump, `seed ${seed}, at a cut`).toBeLessThan(0.02);
      expect(modes.has('turn')).toBe(true);
    }
  }, 30_000);

  it('at the middle of the long side it sits down from the side and, its left taken by the table, gets up the regular way', () => {
    const middle = item('chair', 'dining-chair', -0.2, 0.4 + 0.225 + 0.05, 0.45, 0.45, Math.PI, 0.9);
    const ground = buildNpcNav({ items: [table, middle], interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
    const found = findNpcSeats([table, middle], seatGround(ground)).find((one) => one.itemId === 'chair')!;
    expect(found.tableIn).toBeDefined();
    expect(found.tableOut).toBeUndefined();
    const { mealOnly: _eat, ...eat } = found;
    vi.spyOn(Math, 'random').mockImplementation(seeded(80));
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), ground, 0, 0, 1, model, [], null);
    npc.position.x = 2;
    npc.position.z = 2;
    npc.group.position.set(2, 0, 2);
    const only = new Map([[found.key, found]]);
    expect(planSeat(npc, ground, new Map([[found.key, eat]]), () => 0.5)).toBe(true);
    for (let t = 0; t < 30 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, ground, 0, () => 0.5, only);
    expect(npc.mode).toBe('seated');
    const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
    npc.group.updateMatrixWorld(true);
    const hips = person.getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3());
    expect(Math.hypot(hips.x - found.x, hips.z - found.z)).toBeLessThan(0.03);
    npc.pause = 0;
    stepNpcs([npc], FRAME, ground, 0, () => 0.5, only);
    expect(npc.anim!.current).toBe(npc.anim!.sit!.up);
    for (let t = 0; t < 10 && npc.seat; t += FRAME) {
      stepNpcs([npc], FRAME, ground, 0, () => 0.5, only);
      npc.group.updateMatrixWorld(true);
      const now = person.getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3());
      expect(inside(table, now.x, now.z)).toBe(false);
    }
    expect(npc.seat).toBeNull();
    // Up behind the chair, as from any.
    expect(npc.position.z).toBeGreaterThan(found.z);
  });

  it('without the table clips (the clips file not in), it sits the regular way', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(81));
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, firstOnly, [], null);
    expect(planSeat(npc, nav, plan, () => 0.5)).toBe(true);
    expect(npc.tableWay).toBe(false);
  });
});

describe('the table way, when the floor changes meanwhile (#1203 review)', () => {
  /** A walker seated at the end chair from the side (seed 0), and the steps to it. */
  function seatedFromSide(): NpcState {
    vi.spyOn(Math, 'random').mockImplementation(seeded(82));
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 0, model, [], null);
    npc.position.x = 2;
    npc.position.z = 2;
    npc.group.position.set(2, 0, 2);
    expect(planSeat(npc, nav, plan, () => 0.5)).toBe(true);
    let places: unknown = null;
    for (let t = 0; t < 30 && npc.mode !== 'seated'; t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
      // The places are worked out once, not every frame of the turn.
      if (npc.mode === 'turn' || npc.mode === 'sitDown') {
        places ??= npc.tablePlan!.places;
        expect(npc.tablePlan!.places).toBe(places);
      }
    }
    expect(places).not.toBeNull();
    expect(npc.mode).toBe('seated');
    return npc;
  }

  it('something put where it would stand up: it gets up the regular way, not into it', () => {
    const npc = seatedFromSide();
    // A cabinet at the side way out.
    const cabinet = item('cab', 'cabinet', seat.tableOut!.x, seat.z - 0.2, 0.5, 0.45, 0, 0.9);
    const now = [...items, cabinet];
    const ground = buildNpcNav({ items: now, interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
    const fresh = new Map(findNpcSeats(now, seatGround(ground)).map((one) => [one.key, one]));
    expect(fresh.get(seat.key)!.tableOut).toBeUndefined();
    npc.pause = 0;
    stepNpcs([npc], FRAME, ground, 0, () => 0.5, fresh);
    expect(npc.anim!.current).toBe(npc.anim!.sit!.up);
    const person = npc.anim!.mixer.getRoot() as THREE.Object3D;
    for (let t = 0; t < 10 && npc.seat; t += FRAME) {
      stepNpcs([npc], FRAME, ground, 0, () => 0.5, fresh);
      npc.group.updateMatrixWorld(true);
      const hips = person.getObjectByName('Bip01_Pelvis')!.getWorldPosition(new THREE.Vector3());
      expect(inside(cabinet, hips.x, hips.z)).toBe(false);
    }
    expect(npc.seat).toBeNull();
    expect(inside(cabinet, npc.position.x, npc.position.z, 0.1)).toBe(false);
  });

  it('the chair taken away while it sits down from the side: back on its feet, to free floor, never seated in the air', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(83));
    const npc: NpcState = createNpc(THREE, new THREE.Scene(), nav, 0, 0, 1, model, [], null);
    npc.position.x = 2;
    npc.position.z = 2;
    npc.group.position.set(2, 0, 2);
    expect(planSeat(npc, nav, plan, () => 0.5)).toBe(true);
    for (let t = 0; t < 30 && !(npc.mode === 'sitDown' && npc.anim!.current!.time > 1.5); t += FRAME) stepNpcs([npc], FRAME, nav, 0, () => 0.5, seats);
    expect(npc.anim!.current).toBe(npc.anim!.extra!.sitDownTable);
    const now = [table, other];
    const ground = buildNpcNav({ items: now, interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
    const fresh = new Map(findNpcSeats(now, seatGround(ground)).map((one) => [one.key, one]));
    stepNpcs([npc], FRAME, ground, 0, () => 0.5, fresh);
    expect(npc.seat).toBeNull();
    expect(npc.mode).toBe('leaveSeat');
    expect(npc.group.position.y).toBe(0);
    for (let t = 0; t < 5 && npc.mode === 'leaveSeat'; t += FRAME) {
      stepNpcs([npc], FRAME, ground, 0, () => 0.5, fresh);
      expect(npc.mode).not.toBe('seated');
    }
    expect(npc.mode).not.toBe('leaveSeat');
    expect(isFreeAt(ground, npc.position.x, npc.position.z)).toBe(true);
  });
});
