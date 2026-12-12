import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { floorKeepOut } from '../lib/floor-keep-out';
import { stackStandY } from '../lib/grounds';
import { createNpcBody } from '../lib/npc-bodies';
import { findGardenSeats, findGardenSpots, gardenNavInput, indoorOnly, reachableGardenSpots, standGardenSeats } from '../lib/npc-garden';
import { findNeedSpots } from '../lib/npc-needs';
import { MAX_PATH_POINTS, NPC_RADIUS, type NpcNav, buildNpcNav, isFreeAt, npcGroundY } from '../lib/npc-path';
import { findNpcSeats } from '../lib/npc-seats';
import { seatSurfaceHeight } from '../lib/seat-surface';
import { type NpcState, rehomeNpcs, stepNpcs, streakReach } from './use-npcs';
import type { FurnitureItem, RoomLayout } from '../lib/types';

const FRAME = 1 / 60;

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

/** A rigged walker that can sit, standing at (x, z) with these needs and nowhere to go yet. */
function sitter(x: number, z: number, needs: NpcState['needs']): NpcState {
  const group = new THREE.Group();
  const mixer = new THREE.AnimationMixer(group);
  const clip = (name: string) => mixer.clipAction(new THREE.AnimationClip(name, 1, []));
  const once = (name: string) => {
    const action = clip(name);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    return action;
  };
  const walk = clip('walk');
  walk.play();
  return {
    group,
    position: { x, z },
    speed: 1,
    scale: 1,
    mode: 'walk',
    phase: 0,
    pause: 0,
    repaintSettle: 0,
    seat: null,
    target: { x: 0, z: 0 },
    lift: 0,
    rig: null,
    anim: { mixer, walk, stand: [clip('idle')], current: walk, sit: { down: once('sit-down'), up: once('stand-up'), idle: [clip('sit-idle')] } },
    path: new Float32Array(MAX_PATH_POINTS * 2),
    pathLength: 0,
    pathIndex: 0,
    destination: -1,
    goal: { x: 0, z: 0 },
    arrivalHeading: Number.NaN,
    standHeading: Number.NaN,
    stuck: 0,
    body: createNpcBody(x, z, 0, 0),
    needs,
    seeking: null,
    using: null,
    asleep: false,
  };
}

const ITEMS: FurnitureItem[] = [
  makeItem({ id: 'back', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 4 } }),
  makeItem({ id: 'bench', type: 'garden-bench', name: 'Garden Bench', category: 'outdoor', width: 1.5, depth: 0.5, height: 0.85, position: { x: 1.5, z: 7.5 } }),
  makeItem({ id: 'table', type: 'table', name: 'Table', width: 1.2, depth: 0.8, height: 0.75, position: { x: -2, z: 0 } }),
];

function garden(layout: RoomLayout) {
  const floor = layout.floors[0]!;
  const nav = buildNpcNav({
    items: floor.items,
    interiorWalls: [],
    keepOut: floorKeepOut(layout, 0),
    roomWidth: layout.width,
    roomDepth: layout.height,
    // As the live walkers ask for it (#1156).
    outdoor: gardenNavInput(layout, 0, { anySeat: true }),
  }) as NpcNav;
  const seatList = [...findNpcSeats(floor.items, { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders }), ...findGardenSeats(floor.items)];
  // As the hook does it (#1156).
  standGardenSeats(seatList, floor.items, layout, nav);
  const seats = new Map(seatList.map((seat) => [seat.key, seat]));
  const spots = [...findNeedSpots(floor.items, seatList), ...findGardenSpots(floor.items, seatList, { nav, building: layout })];
  return { nav, seats, spots, indoor: indoorOnly(nav, seats, spots) };
}

describe('walkers in the garden (#913)', () => {
  const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS })], terrain: { frontY: 0, backY: 0.3 } });
  const { nav, seats, spots, indoor } = garden(layout);

  it('strolls out on the lot and walks indoors, at the stroll’s slower pace (#1194)', () => {
    const npc = sitter(-1, -2, { hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
    const stroll = npc.anim!.mixer.clipAction(new THREE.AnimationClip('stroll', 1, []));
    npc.anim!.extra = { stroll };
    const random = seeded(913);
    let strolled = false;
    let walkedIndoors = false;
    for (let t = 0; t < 40 && npc.mode !== 'seated'; t += FRAME) {
      const before = { ...npc.position };
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if (npc.mode !== 'walk' || npc.stuck > 0) continue;
      const outside = !nav.outdoor!.indoors(npc.position.x, npc.position.z);
      const step = Math.hypot(npc.position.x - before.x, npc.position.z - before.z);
      if (npc.anim!.current === stroll) {
        strolled = true;
        expect(step).toBeLessThanOrEqual(npc.speed * 0.8 * FRAME + 1e-9);
      }
      // Well inside: the clip changes at waypoints, not on the threshold.
      if (!outside && npc.position.z < 2 && npc.anim!.current === npc.anim!.walk) walkedIndoors = true;
      if (outside && npc.position.z > 6) expect(npc.anim!.current).toBe(stroll);
    }
    expect(walkedIndoors).toBe(true);
    expect(strolled).toBe(true);
  });

  it('strolls into and out of the garden bench at the stroll’s pace, its feet not sliding (review of #1194)', () => {
    const npc = sitter(-1, -2, { hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
    const stroll = npc.anim!.mixer.clipAction(new THREE.AnimationClip('stroll', 1, []));
    npc.anim!.extra = { stroll };
    const random = seeded(913);
    let stepsChecked = 0;
    let left = false;
    for (let t = 0; t < 120 && !left; t += FRAME) {
      const before = { ...npc.position };
      const mode = npc.mode;
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if ((mode === 'settle' || mode === 'leaveSeat') && npc.mode === mode && npc.anim!.current === stroll && npc.stuck === 0) {
        stepsChecked += 1;
        expect(Math.hypot(npc.position.x - before.x, npc.position.z - before.z)).toBeLessThanOrEqual(npc.speed * 0.8 * FRAME + 1e-9);
      }
      if (mode === 'leaveSeat' && npc.mode !== 'leaveSeat') left = true;
    }
    expect(left).toBe(true);
    expect(stepsChecked).toBeGreaterThan(5);
  });

  it('a tired walker goes out of the back door, sits on the bench at the lawn’s height, and is rested', () => {
    expect(nav.outdoor).not.toBeNull();
    const npc = sitter(-1, -2, { hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
    const random = seeded(913);
    let sat = false;
    let seatedY = 0;
    for (let t = 0; t < 40 && !(sat && npc.mode === 'leaveSeat'); t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if (npc.mode === 'seated' && npc.seat?.itemId === 'bench') {
        sat = true;
        seatedY = npc.group.position.y;
      }
      // Never through a wall: on free floor, in the doorway, or stepping into the seat.
      if (npc.mode === 'walk') {
        const inDoorway = Math.abs(npc.position.z - 4) < 0.7 && Math.abs(npc.position.x) < 0.45 - NPC_RADIUS + 0.1;
        expect(isFreeAt(nav, npc.position.x, npc.position.z) || inDoorway || npc.stuck > 0).toBe(true);
      }
    }
    expect(sat).toBe(true);
    expect(npc.needs.energy).toBeGreaterThan(0.5);
    // The ground behind the house is 0.3 m up: the sitter is lifted with it.
    expect(seatedY).toBeGreaterThan(0.25);
  });

  it('when it starts to rain, a sitter on the bench gets up and comes back in', () => {
    const npc = sitter(-1, -2, { hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
    const random = seeded(7);
    for (let t = 0; t < 40 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
    expect(npc.seat?.itemId).toBe('bench');
    // Rain: the garden closes, as the hook does it.
    nav.outdoorOpen = false;
    let inside = false;
    for (let t = 0; t < 40 && !inside; t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, indoor.seats, null, indoor.spots, 12);
      inside = Math.abs(npc.position.z) < 3.5 && Math.abs(npc.position.x) < 3.5;
    }
    nav.outdoorOpen = true;
    expect(inside).toBe(true);
    expect(npc.group.position.y).toBeCloseTo(0, 5);
  });
});

describe('any seat set out in the garden (#1156)', () => {
  const door = ITEMS[0]!;
  const chair = (id: string, x: number, z: number): FurnitureItem =>
    makeItem({ id, type: 'dining-chair', name: 'Dining Chair', category: 'seating', width: 0.45, depth: 0.5, height: 0.9, position: { x, z } });
  const deck = { id: 'deck', kind: 'deck' as const, x: -3, z: 4.2, w: 6, d: 4 };

  function tiredWalkerSits(layout: RoomLayout, seatId: string, seed: number): { sat: boolean; rested: boolean } {
    const { seats, spots, nav } = garden(layout);
    const npc = sitter(-1, -2, { hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
    const random = seeded(seed);
    let sat = false;
    for (let t = 0; t < 40 && !(sat && npc.mode === 'leaveSeat'); t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if (npc.mode === 'seated' && npc.seat?.itemId === seatId) sat = true;
    }
    return { sat, rested: npc.needs.energy > 0.5 };
  }

  it('a tired walker rests on a dining chair on the lawn, the only seat outside', () => {
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [door, chair('lawn-chair', 1.5, 7)] })] });
    expect(garden(layout).nav.outdoor).not.toBeNull();
    expect(tiredWalkerSits(layout, 'lawn-chair', 1156)).toEqual({ sat: true, rested: true });
    // And the household summary counts it as a place to rest.
    expect(reachableGardenSpots(layout).some((spot) => spot.itemId === 'lawn-chair' && spot.need === 'energy')).toBe(true);
  });

  it('a tired walker rests on an untucked dining chair on the deck', () => {
    const items = [door, chair('deck-chair', 1.5, 7), makeItem({ id: 'deck-table', type: 'table', name: 'Table', category: 'tables', width: 1.2, depth: 0.8, height: 0.75, position: { x: -1.5, z: 6.5 } })];
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })], grounds: [deck] });
    expect(tiredWalkerSits(layout, 'deck-chair', 7)).toEqual({ sat: true, rested: true });
  });

  it('walkers eat at a deck table at mealtimes, on the chairs tucked in at it (the issue’s setup)', () => {
    const fridge = makeItem({ id: 'fridge', type: 'fridge', name: 'Fridge', category: 'kitchen', width: 0.7, depth: 0.7, height: 1.8, position: { x: 2.5, z: -3.4 } });
    const table = makeItem({ id: 'deck-table', type: 'table', name: 'Table', category: 'tables', width: 1.2, depth: 0.8, height: 0.75, position: { x: 0, z: 6.5 } });
    // Tucked in at the table, facing it: meal seats only (#904), on the deck too.
    const items = [door, fridge, table, chair('c1', 0, 5.95), { ...chair('c2', 0, 7.05), rotation: Math.PI }];
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })], grounds: [deck] });
    const { nav, seats, spots } = garden(layout);
    expect(spots.filter((spot) => spot.meal).map((spot) => spot.itemId).sort()).toEqual(['c1', 'c2']);
    expect(spots.filter((spot) => !spot.meal && (spot.itemId === 'c1' || spot.itemId === 'c2'))).toEqual([]);
    for (const seed of [1, 2, 3]) {
      const npc = sitter(-1, -2, { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 });
      const random = seeded(seed);
      for (let t = 0; t < 60 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 13);
      expect(npc.mode).toBe('seated');
      expect(npc.using).toBe('hunger');
      expect(['c1', 'c2']).toContain(npc.seat?.itemId);
    }
  });

  it('a chair on the porch is the house’s, not a garden seat, and keeps its height', () => {
    const entrance = { width: 2, depth: 1.5, offset: 0 };
    const porchDoor = makeItem({ id: 'pd', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: -2.5 } });
    const porchChair = chair('porch-chair', 0.6, -3.4);
    const layout = makeLayout({ width: 8, height: 8, entrance, floors: [makeFloor({ items: [porchDoor, porchChair, chair('lawn', 2, -6)] })] });
    const { nav, spots, seats } = garden(layout);
    expect(nav.outdoor).not.toBeNull();
    expect(spots.some((spot) => spot.itemId === 'lawn' && spot.need === 'energy')).toBe(true);
    expect(spots.some((spot) => spot.itemId === 'porch-chair')).toBe(false);
    expect(seats.get('porch-chair:0')!.seatHeight).toBe(seatSurfaceHeight(porchChair));
    // Alone on the porch it opens no lot, as before.
    const alone = makeLayout({ width: 8, height: 8, entrance, floors: [makeFloor({ items: [porchDoor, porchChair] })] });
    expect(gardenNavInput(alone, 0, { anySeat: true })).toBeNull();
  });

  it('opens the lot for a seat only when asked: the move-in day and the pets keep the outdoor pieces alone', () => {
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [door, chair('lawn-chair', 1.5, 7)] })] });
    expect(gardenNavInput(layout, 0)).toBeNull();
    expect(gardenNavInput(layout, 0, { anySeat: true })).not.toBeNull();
  });

  it('a seat out on a slope sits at the height it stands at, not the eased ground under the sitter', () => {
    // Just off the back wall, where the walker's ground eases in from the floor's height.
    const item = chair('slope-chair', 2, 4.3);
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [door, item] })], terrain: { frontY: 0, backY: 0.3 } });
    const { nav, seats } = garden(layout);
    const seat = [...seats.values()].find((candidate) => candidate.itemId === 'slope-chair')!;
    const base = stackStandY(item, layout.floors[0]!.items, 0, layout)!;
    expect(Math.abs(base - npcGroundY(nav, seat.x, seat.z))).toBeGreaterThan(0.01);
    expect(npcGroundY(nav, seat.x, seat.z) + seat.seatHeight).toBeCloseTo(base + seatSurfaceHeight(item)!, 6);
  });

  it('leaves a sofa (already a place to rest) and seats indoors as they were', () => {
    const sofa = makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', category: 'seating', width: 2, depth: 0.9, height: 0.85, position: { x: 1.5, z: 7 } });
    const inside = chair('inside', -2, -2);
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [door, sofa, inside] })] });
    const { nav, spots, seats } = garden(layout);
    expect(nav.outdoor).not.toBeNull();
    const keys = spots.map((spot) => spot.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(spots.some((spot) => spot.itemId === 'inside')).toBe(false);
    expect(seats.get('inside:0')!.seatHeight).toBe(seatSurfaceHeight(inside));
  });
});

describe('walkers cut off outside (#913 review)', () => {
  const bench = ITEMS[1]!;
  const pen: FurnitureItem[] = [
    { x: 1.5, z: 6.3, r: 0, w: 3.2 },
    { x: 1.5, z: 8.7, r: 0, w: 3.2 },
    { x: -0.1, z: 7.5, r: Math.PI / 2, w: 2.6 },
    { x: 3.1, z: 7.5, r: Math.PI / 2, w: 2.6 },
  ].map(({ x, z, r, w }, i) => makeItem({ id: `pen${i}`, type: 'fence', name: 'Fence', category: 'outdoor', width: w, depth: 0.15, height: 1.2, position: { x, z }, rotation: r }));

  function seatedOnBench(nav: NpcNav, seats: ReadonlyMap<string, import('../lib/npc-seats').NpcSeat>): NpcState {
    const seat = [...seats.values()].find((candidate) => candidate.itemId === bench.id)!;
    const npc = sitter(seat.x, seat.z, { hunger: 1, energy: 0.5, fun: 1, hygiene: 1 });
    npc.seat = seat;
    npc.mode = 'seated';
    npc.pause = 10;
    npc.lift = 0.1;
    expect(nav).toBeTruthy();
    return npc;
  }

  it('a fence run between a walker and the door: it is brought in, standing, not left there', () => {
    const before = garden(makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS })] }));
    const npc = seatedOnBench(before.nav, before.seats);
    const after = garden(makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [...ITEMS, ...pen] })] }));
    rehomeNpcs([npc], after.nav, 0, seeded(1));
    expect(npc.seat).toBeNull();
    expect(npc.mode).toBe('pause');
    expect(Math.abs(npc.position.x)).toBeLessThan(4);
    expect(Math.abs(npc.position.z)).toBeLessThan(4);
    expect(npc.group.position.y).toBe(0);
  });

  it('the lot gone (the door removed) with a walker on the bench: it stands up indoors', () => {
    const before = garden(makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS })] }));
    const npc = seatedOnBench(before.nav, before.seats);
    const after = garden(makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS.slice(1) })] }));
    expect(after.nav.outdoor).toBeNull();
    rehomeNpcs([npc], after.nav, 0, seeded(2));
    expect(npc.mode).toBe('pause');
    expect(npc.seat).toBeNull();
    expect(Math.abs(npc.position.z)).toBeLessThan(4);
    // And it never walks back out through the wall.
    const random = seeded(3);
    for (let t = 0; t < 20; t += FRAME) {
      stepNpcs([npc], FRAME, after.nav, 0, random, after.seats, null, after.spots, 12);
      expect(Math.abs(npc.position.z)).toBeLessThan(4);
    }
  });
});

describe('fun in the garden (#913)', () => {
  const items: FurnitureItem[] = [
    makeItem({ id: 'back', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 4 } }),
    makeItem({ id: 'picnic', type: 'picnic-table', name: 'Picnic Table', category: 'outdoor', width: 1.8, depth: 1.4, height: 0.75, position: { x: -2, z: 8 } }),
  ];
  const { nav, seats, spots } = garden(makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })] }));

  it('a bored walker goes out to the picnic table, sits facing it, and has fun', () => {
    const npc = sitter(1, -2, { hunger: 1, energy: 1, fun: 0.05, hygiene: 1 });
    const random = seeded(4);
    let sat = false;
    for (let t = 0; t < 40 && !(sat && npc.mode === 'leaveSeat'); t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if (npc.mode === 'seated' && npc.seat?.itemId === 'picnic') {
        sat = true;
        // Facing the table's long axis.
        expect(Math.cos(npc.group.rotation.y) * (8 - npc.seat.z)).toBeGreaterThan(0);
      }
    }
    expect(sat).toBe(true);
    expect(npc.needs.fun).toBeGreaterThan(0.5);
  });
});

describe('the walkers\' sun streak reach (#670)', () => {
  const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS })] });
  const { nav } = garden(layout);
  const toward = (dx: number, dz: number, length = 3) => ({ yaw: Math.atan2(dx, dz), length, strength: 1 });

  it('casts none indoors: the roof and walls shade the floor', () => {
    expect(streakReach(nav, 0, 0, toward(0, 1))).toBe(0);
  });

  it('runs its full length outdoors away from the house', () => {
    expect(streakReach(nav, 0, 6, toward(0, 1))).toBe(3);
  });

  it('stops at the footprint rather than climbing the wall', () => {
    // 2 m from the back wall, a 3 m streak toward it.
    const reach = streakReach(nav, 0, 6, toward(0, -1));
    expect(reach).toBeGreaterThan(1.7);
    expect(reach).toBeLessThanOrEqual(2);
  });

  it('casts none on a storey with no lot (upstairs) or with no sun', () => {
    const upstairs = buildNpcNav({ items: [], interiorWalls: [], keepOut: [], roomWidth: 8, roomDepth: 8 }) as NpcNav;
    expect(streakReach(upstairs, 0, 0, toward(0, 1))).toBe(0);
    expect(streakReach(nav, 0, 6, { yaw: 0, length: 0, strength: 0 })).toBe(0);
  });
});
