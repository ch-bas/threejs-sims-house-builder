import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG, ROOM_TEMPLATES } from '../lib/constants';
import { type PlayerBody, createNpcBody, createNpcHandOff } from '../lib/npc-bodies';
import { findNeedSpots } from '../lib/npc-needs';
import { MAX_PATH_POINTS, NPC_RADIUS, type NpcNav, buildNpcNav, cellAt, cellX, cellZ, findNpcPath, isFreeAt, seatGround } from '../lib/npc-path';
import { needBias } from '../lib/npc-schedule';
import { type NpcSeat, findNpcSeats, isNpcSeat } from '../lib/npc-seats';
import { CHILD_SEATED, PERSON_MEASURES } from '../lib/person-measures';
import { moodColour, moodSize } from '../lib/walker-card';
import { type NeedBubbleAtlas, buildNeedBubble } from '../three/need-bubbles';
import { createWalkerMoods } from '../three/walker-moods';
import {
  NPC_REPAINT,
  NPC_MOVED_REPAINT,
  NPC_STILL,
  type NpcSeats,
  type NpcState,
  collectWatchedTvs,
  drawMoods,
  dropLostTv,
  planNeed,
  planRoute,
  planSeat,
  rehomeNpcs,
  admitLatecomers,
  childStillComing,
  sitLift,
  stepNpcs,
  walkerSun,
  wayAheadBlocked,
} from './use-npcs';
import type { KeepOutRect } from '../lib/geometry';
import type { FurnitureItem, InteriorWall } from '../lib/types';

const FRAME = 1 / 60;

/** Deterministic PRNG (mulberry32). */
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

function makeNav(items: FurnitureItem[] = [], walls: InteriorWall[] = [], keepOut: KeepOutRect[] = []): NpcNav {
  const nav = buildNpcNav({ items, interiorWalls: walls, keepOut, roomWidth: 8, roomDepth: 8 });
  if (!nav) throw new Error('no nav');
  return nav;
}

const OPEN = makeNav();

/** A procedural-less walker at the origin with a one-leg route to `to`. */
function walker(overrides: Partial<NpcState> = {}, to = { x: 2, z: 0 }): NpcState {
  const path = new Float32Array(MAX_PATH_POINTS * 2);
  path[0] = to.x;
  path[1] = to.z;
  return {
    group: new THREE.Group(),
    position: { x: 0, z: 0 },
    speed: 1,
    scale: 1,
    mode: overrides.pause ? 'pause' : 'walk',
    phase: 0,
    pause: 0,
    repaintSettle: 0,
    seat: null,
    target: { x: 0, z: 0 },
    lift: 0,
    rig: null,
    anim: null,
    path,
    pathLength: 1,
    pathIndex: 0,
    destination: -1,
    goal: { x: 0, z: 0 },
    arrivalHeading: Number.NaN,
    standHeading: Number.NaN,
    stuck: 0,
    body: createNpcBody(0, 0, 0, 0),
    needs: { hunger: 1, energy: 1, fun: 1, hygiene: 1 },
    seeking: null,
    using: null,
    asleep: false,
    ...overrides,
  };
}

function rigged(overrides: Partial<NpcState> = {}, to?: { x: number; z: number }): NpcState {
  const group = new THREE.Group();
  const mixer = new THREE.AnimationMixer(group);
  const clip = (name: string) => new THREE.AnimationClip(name, 1, []);
  const walk = mixer.clipAction(clip('walk'));
  const idle = mixer.clipAction(clip('idle'));
  walk.play();
  return walker({ group, anim: { mixer, walk, stand: [idle], current: walk }, ...overrides }, to);
}

describe('stepNpcs repaint requests (#400)', () => {
  it('a walking figure moves: repaint', () => {
    expect(stepNpcs([rigged()], FRAME, OPEN, 0)).toBe(NPC_MOVED_REPAINT);
  });

  it('a rigged figure idling at its waypoint only needs a repaint', () => {
    expect(stepNpcs([rigged({ pause: 3 })], FRAME, OPEN, 0)).toBe(NPC_REPAINT);
  });

  it('keeps repainting while a stopped figure settles, then lets it rest', () => {
    // Arrive at the waypoint this frame.
    const npc = rigged({}, { x: 0.05, z: 0 });
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_MOVED_REPAINT);
    npc.pause = 10; // make sure it stays put for the rest of the test
    const changes: number[] = [];
    for (let frame = 0; frame < 60; frame += 1) changes.push(stepNpcs([npc], FRAME, OPEN, 0));
    const settled = changes.indexOf(NPC_REPAINT);
    // The 0.35 s crossfade into the standing pose, give or take a frame.
    expect(settled).toBeGreaterThanOrEqual(20);
    expect(settled).toBeLessThanOrEqual(22);
    expect(changes.slice(0, settled).every((c) => c === NPC_MOVED_REPAINT)).toBe(true);
    expect(changes.slice(settled).every((c) => c === NPC_REPAINT)).toBe(true);
  });

  it('one walker on the move outweighs another idling', () => {
    expect(stepNpcs([rigged({ pause: 3 }), rigged()], FRAME, OPEN, 0)).toBe(NPC_MOVED_REPAINT);
  });

  it('procedural walkers standing still need nothing', () => {
    expect(stepNpcs([walker({ pause: 3 })], FRAME, OPEN, 0)).toBe(NPC_STILL);
  });

  it('turning to face the furniture at a stop repaints, then rests', () => {
    const npc = walker({ pause: 3, standHeading: Math.PI / 2 });
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_MOVED_REPAINT);
    for (let frame = 0; frame < 30; frame += 1) stepNpcs([npc], FRAME, OPEN, 0);
    expect(npc.group.rotation.y).toBeCloseTo(Math.PI / 2, 2);
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_STILL);
  });
});

/** Distance from a point to an item's (rotated) footprint, in Three's rotY convention. */
function gapTo(item: FurnitureItem, x: number, z: number): number {
  const rotation = item.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const dx = x - item.position!.x;
  const dz = z - item.position!.z;
  const lx = Math.abs(dx * cos - dz * sin) - item.width / 2;
  const lz = Math.abs(dx * sin + dz * cos) - item.depth / 2;
  return Math.hypot(Math.max(0, lx), Math.max(0, lz));
}

function furniture(id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0): FurnitureItem {
  return { id, type, name: id, width, depth, height: type === 'stairs' ? 3 : 0.8, color: '#000', icon: '', rotation, position: { x, z } };
}

describe('routes longer than the path buffer', () => {
  // A serpentine of partitions 1 m apart with the gap at alternate ends:
  // end to end takes far more than MAX_PATH_POINTS legs.
  const walls: InteriorWall[] = [];
  for (let i = 0; i < 17; i++) {
    const x = -8 + i;
    walls.push(i % 2 === 0 ? { id: `w${i}`, x1: x, z1: -4, x2: x, z2: 2.4 } : { id: `w${i}`, x1: x, z1: -2.4, x2: x, z2: 4 });
  }
  const nav = buildNpcNav({ items: [], interiorWalls: walls, keepOut: [], roomWidth: 20, roomDepth: 8 })!;

  it('carries on past the buffer and arrives at the destination it set out for', () => {
    const npc = walker({ position: { x: -9, z: 0 }, pathLength: 0 });
    const goal = cellAt(nav, 9, 0);
    npc.pathLength = findNpcPath(nav, -9, 0, goal, npc.path);
    expect(npc.pathLength).toBe(MAX_PATH_POINTS); // truncated
    npc.destination = goal;
    npc.goal = { x: cellX(nav, goal), z: cellZ(nav, goal) };
    const random = seeded(1);
    let frames = 0;
    while (npc.pause <= 0 && frames < 120 * 60) {
      stepNpcs([npc], FRAME, nav, 0, random);
      frames++;
    }
    expect(npc.pause).toBeGreaterThan(0);
    expect(Math.hypot(npc.position.x - cellX(nav, goal), npc.position.z - cellZ(nav, goal))).toBeLessThan(0.15);
  });
});

describe('walkers on a furnished floor (#452)', () => {
  // Two rooms split at x = 0 by a partition with a door at z = 2; a sofa,
  // a rotated table, a stair flight and a stairwell hole in the way.
  const wall: InteriorWall = { id: 'w', x1: 0, z1: -4, x2: 0, z2: 4 };
  const door = { ...furniture('door', 'door', 0, 2, 0.9, 0.12), height: 2.05 };
  const sofa = furniture('sofa', 'sofa', -2, -1, 2, 0.9);
  const table = furniture('table', 'table', 2, -1.5, 1.4, 0.8, Math.PI / 5);
  const stairs = furniture('stairs', 'stairs', 2.6, 1.6, 1.2, 2.4);
  const hole: KeepOutRect = { x0: -3, x1: -1.8, z0: 1.4, z1: 3.2, hole: true };
  const nav = makeNav([door, sofa, table, stairs], [wall], [hole]);

  function spawn(random: () => number, count: number): NpcState[] {
    const npcs: NpcState[] = [];
    for (let i = 0; i < count; i++) {
      const cell = nav.free[Math.floor(random() * nav.freeCount)]!;
      const x = nav.x0 + ((cell % nav.cols) + 0.5) * nav.cellW;
      const z = nav.z0 + (Math.floor(cell / nav.cols) + 0.5) * nav.cellD;
      const npc = walker({ position: { x, z }, pathLength: 0 });
      planRoute(npc, nav, random);
      npcs.push(npc);
    }
    return npcs;
  }

  // Deterministic and CPU-bound (7,200 frames): a busy machine only slows it,
  // so it gets more than the 5 s default (#733).
  it('never walks into furniture, the partition, the stairs or the stairwell, and gets around', () => {
    const random = seeded(452);
    const npcs = spawn(random, 4);
    const side = npcs.map((npc) => Math.sign(npc.position.x));
    let crossings = 0;
    const slack = 0.02;
    // Two simulated minutes at 60 fps.
    for (let frame = 0; frame < 120 * 60; frame++) {
      stepNpcs(npcs, FRAME, nav, 0, random);
      npcs.forEach((npc, index) => {
        const { x, z } = npc.position;
        for (const blocker of [sofa, table, stairs]) expect(gapTo(blocker, x, z)).toBeGreaterThan(NPC_RADIUS - slack);
        const holeGap = Math.hypot(
          Math.max(0, hole.x0 - x, x - hole.x1),
          Math.max(0, hole.z0 - z, z - hole.z1)
        );
        expect(holeGap).toBeGreaterThan(NPC_RADIUS - slack);
        // On the partition's line only through the door's gap.
        if (Math.abs(x) < 0.08 + NPC_RADIUS - slack) expect(Math.abs(z - 2)).toBeLessThan(0.45);
        const now = Math.sign(x);
        if (now !== 0 && now !== side[index]) {
          crossings += 1;
          side[index] = now;
        }
      });
    }
    // The door gets used: walkers wander between the rooms.
    expect(crossings).toBeGreaterThan(2);
  }, 30_000);

  it('is deterministic for a given random source', () => {
    const run = () => {
      const random = seeded(9);
      const npcs = spawn(random, 3);
      for (let frame = 0; frame < 600; frame++) stepNpcs(npcs, FRAME, nav, 0, random);
      return npcs.map((npc) => [npc.position.x, npc.position.z]);
    };
    expect(run()).toEqual(run());
  });

  it('steps a walker out of furniture dropped on it and re-routes it', () => {
    const npc = walker({ position: { x: -2, z: -1 } });
    rehomeNpcs([npc], nav, 0, seeded(3));
    expect(gapTo(sofa, npc.position.x, npc.position.z)).toBeGreaterThanOrEqual(NPC_RADIUS);
    expect(npc.group.position.x).toBe(npc.position.x);
    // Its body goes with it, step or no step (reduced motion).
    expect(npc.body.collider).toMatchObject({ cx: npc.position.x, cz: npc.position.z });
    expect(npc.pathLength).toBeGreaterThan(0);
  });

  it("doesn't pick a stop another walker already claimed", () => {
    const random = seeded(11);
    for (let trial = 0; trial < 40; trial++) {
      const [first, second] = spawn(random, 2);
      planRoute(second!, nav, random, [first!, second!]);
      const end = (npc: NpcState) => [npc.goal.x, npc.goal.z] as const;
      const [ax, az] = end(first!);
      const [bx, bz] = end(second!);
      expect(Math.hypot(ax - bx, az - bz)).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('gives up on a destination it cannot make progress toward', () => {
    // A stale route straight through the sofa.
    const npc = walker({ position: { x: -2, z: -2.2 } }, { x: -2, z: 0.5 });
    const random = seeded(5);
    for (let frame = 0; frame < 3 * 60; frame++) stepNpcs([npc], FRAME, nav, 0, random);
    expect(gapTo(sofa, npc.position.x, npc.position.z)).toBeGreaterThan(NPC_RADIUS - 0.02);
    expect(npc.path[0] === -2 && npc.path[1] === 0.5).toBe(false);
  });
});

/** One-second clips: the sit, stand and activity actions a full rig carries. */
function seatedRig(overrides: Partial<NpcState> = {}, to?: { x: number; z: number }): NpcState {
  const npc = rigged(overrides, to);
  const mixer = npc.anim!.mixer;
  const once = (name: string) => {
    const action = mixer.clipAction(new THREE.AnimationClip(name, 1, []));
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    return action;
  };
  npc.anim!.sit = {
    down: once('sit-down'),
    up: once('stand-up'),
    idle: [mixer.clipAction(new THREE.AnimationClip('sit-idle', 1, []))],
  };
  return npc;
}

function seatsOf(items: FurnitureItem[]): NpcSeats {
  return new Map(findNpcSeats(items).map((seat) => [seat.key, seat]));
}

describe('walkers stop for each other', () => {
  it('sees another person ahead, but not one behind, to the side or far off', () => {
    const npc = walker({}, { x: 2, z: 0 });
    expect(wayAheadBlocked(npc, [npc, walker({ position: { x: 0.6, z: 0.1 } })])).toBe(true);
    expect(wayAheadBlocked(npc, [npc, walker({ position: { x: -0.6, z: 0 } })])).toBe(false);
    expect(wayAheadBlocked(npc, [npc, walker({ position: { x: 0, z: 0.6 } })])).toBe(false);
    expect(wayAheadBlocked(npc, [npc, walker({ position: { x: 1.5, z: 0 } })])).toBe(false);
  });

  it('stops for a visitor on the lot (the delivery, #1207), as for the pet', () => {
    const npc = walker({}, { x: 2, z: 0 });
    const visitor = createNpcBody(0.6, 0.05, 0, 0);
    expect(wayAheadBlocked(npc, [npc], null, null, visitor)).toBe(true);
    expect(wayAheadBlocked(npc, [npc], null, null, createNpcBody(-0.6, 0, 0, 0))).toBe(false);
    const random = seeded(3);
    for (let t = 0; t < 1.2; t += FRAME) stepNpcs([npc], FRAME, OPEN, 0, random, undefined, null, undefined, Number.NaN, null, visitor);
    expect(npc.mode).toBe('blocked');
    expect(npc.position.x).toBeLessThan(0.3);
  });

  it('two walkers heading at each other stop rather than pass through', () => {
    const a = walker({ position: { x: -1, z: 0 } }, { x: 2, z: 0 });
    const b = walker({ position: { x: 1, z: 0 } }, { x: -2, z: 0 });
    const random = seeded(1);
    for (let t = 0; t < 1.2; t += FRAME) stepNpcs([a, b], FRAME, OPEN, 0, random);
    expect(a.mode).toBe('blocked');
    expect(b.mode).toBe('blocked');
    expect(b.position.x - a.position.x).toBeGreaterThan(0.5);
  });

  it('after the wait, walks on (somewhere else when still blocked)', () => {
    const random = seeded(2);
    const a = walker({ position: { x: -1, z: 0 } }, { x: 2, z: 0 });
    const b = walker({ position: { x: 1, z: 0 } }, { x: -2, z: 0 });
    for (let t = 0; t < 1.2; t += FRAME) stepNpcs([a, b], FRAME, OPEN, 0, random);
    for (let t = 0; t < 2 && a.mode === 'blocked'; t += FRAME) stepNpcs([a, b], FRAME, OPEN, 0, random);
    expect(a.mode).not.toBe('blocked');
    expect(a.path[0] === 2 && a.path[1] === 0).toBe(false);
  });
});

describe('walkers sit down', () => {
  const chair = furniture('chair', 'chair', 0, 0, 0.5, 0.5);
  const nav = makeNav([chair]);
  const seats = seatsOf([chair]);
  const seat = seats.get('chair:0')!;

  function headingForChair(): NpcState {
    const npc = seatedRig({ position: { x: 0, z: 2 }, pathLength: 0 });
    expect(planSeat(npc, nav, seats, seeded(1))).toBe(true);
    return npc;
  }

  it('walks to the chair, turns to face its way, sits, then gets up and steps back out', () => {
    const npc = headingForChair();
    expect(npc.seat).toBe(seat);
    const modes = new Set<string>();
    const random = seeded(4);
    for (let t = 0; t < 8 && npc.mode !== 'seated'; t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats);
      modes.add(npc.mode);
    }
    expect([...modes]).toEqual(expect.arrayContaining(['walk', 'settle', 'turn', 'sitDown', 'seated']));
    expect(npc.group.rotation.y).toBeCloseTo(0);
    // Feet just in front of the seat, which faces +z.
    expect(npc.position.z).toBeGreaterThan(0);
    expect(npc.position.z).toBeLessThan(0.5);

    npc.pause = 0;
    for (let t = 0; t < 4 && npc.seat; t += FRAME) stepNpcs([npc], FRAME, nav, 0, random, seats);
    expect(npc.seat).toBeNull();
    // Back at the approach point, clear of the chair's footprint.
    expect(gapTo(chair, npc.position.x, npc.position.z)).toBeGreaterThan(NPC_RADIUS);
    expect(npc.lift).toBe(0);
    expect(npc.mode).toBe('pause');
  });

  it('gets up when its chair is moved away', () => {
    const npc = seatedRig({ seat, mode: 'seated', pause: 30 });
    stepNpcs([npc], FRAME, nav, 0, seeded(1), seatsOf([{ ...chair, position: { x: 2, z: 2 } }]));
    expect(npc.mode).toBe('standUp');
  });

  it('steps out to free floor when its chair is moved onto the way out', () => {
    // The chair slides forward over the approach point the sitter would leave by.
    const moved = { ...chair, position: { x: 0, z: 0.6 } };
    const movedNav = makeNav([moved]);
    const npc = seatedRig({ seat, mode: 'seated', pause: 30, position: { x: 0, z: 0.27 } });
    const random = seeded(3);
    for (let t = 0; t < 4 && npc.mode !== 'pause'; t += FRAME) stepNpcs([npc], FRAME, movedNav, 0, random, seatsOf([moved]));
    expect(npc.mode).toBe('pause');
    expect(npc.seat).toBeNull();
    expect(gapTo(moved, npc.position.x, npc.position.z)).toBeGreaterThan(NPC_RADIUS - 0.02);
  });

  it('steps out of a chair turned in place while it was stepping in', () => {
    // Turned a quarter in place: the seat's slot moves, and the chair's
    // footprint still covers the spot the walker turns on.
    const turned = { ...chair, rotation: Math.PI / 2 };
    const turnedNav = makeNav([turned]);
    const npc = seatedRig({ seat, mode: 'turn', position: { x: 0, z: 0.27 } });
    const random = seeded(6);
    let overlapping = 0;
    for (let t = 0; t < 3 && npc.mode !== 'pause'; t += FRAME) {
      stepNpcs([npc], FRAME, turnedNav, 0, random, seatsOf([turned]));
      if (gapTo(turned, npc.position.x, npc.position.z) < NPC_RADIUS - 0.02) overlapping += FRAME;
    }
    expect(npc.mode).toBe('pause');
    expect(npc.seat).toBeNull();
    expect(gapTo(turned, npc.position.x, npc.position.z)).toBeGreaterThan(NPC_RADIUS - 0.02);
    // Out within a stride or so, not after a whole stop.
    expect(overlapping).toBeLessThan(0.5);
  });

  it("gives up a seat it hasn't reached when the seat is deleted", () => {
    const npc = headingForChair();
    stepNpcs([npc], FRAME, nav, 0, seeded(1), seatsOf([]));
    expect(npc.seat).toBeNull();
  });

  it('one person per seat, and none in a seat with no room in front', () => {
    const sitter = seatedRig({ seat, mode: 'seated', pause: 30 });
    const npc = seatedRig({ position: { x: 0, z: 2 }, pathLength: 0 });
    expect(planSeat(npc, nav, seats, seeded(1), [sitter, npc])).toBe(false);
    // A chair tucked under a table: its approach point is inside the table.
    const tucked = furniture('tucked', 'chair', 0, 0, 0.5, 0.5);
    const table = furniture('table', 'table', 0, 0.8, 1.2, 0.8);
    const tableNav = makeNav([tucked, table]);
    expect(planSeat(npc, tableNav, seatsOf([tucked, table]), seeded(1))).toBe(false);
  });

  it('a floor edit leaves a seated walker in its seat', () => {
    const npc = seatedRig({ seat, mode: 'seated', pause: 30, position: { x: seat.x, z: seat.z + 0.2 } });
    rehomeNpcs([npc], nav, 0, seeded(1));
    expect(npc.mode).toBe('seated');
    expect(npc.seat).toBe(seat);
    expect(npc.position).toEqual({ x: seat.x, z: seat.z + 0.2 });
  });

  it('procedural walkers never sit', () => {
    const random = seeded(7);
    const npc = walker({ position: { x: 0, z: 2 }, pathLength: 0 });
    for (let t = 0; t < 60; t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats);
      expect(npc.seat).toBeNull();
    }
  });
});

describe('getting into bed from the side (#1206)', () => {
  // A double bed, its foot at a blanket box, a bedside table at the head on each side.
  const bed = { ...furniture('bed', 'bed', 0, 0, 1.6, 2.1), height: 0.6 };
  const box = furniture('box', 'blanket-box', 0, 1.05 + 0.225, 0.9, 0.45);
  const tables = [furniture('t1', 'nightstand', -1.05, -0.85, 0.45, 0.4), furniture('t2', 'nightstand', 1.05, -0.85, 0.45, 0.4)];
  const items = [bed, box, ...tables];
  const nav = makeNav(items);
  const seats = new Map(findNpcSeats(items, seatGround(nav)).map((seat) => [seat.key, seat]));

  it('two sleepers walk round the box, sit on the edge, each on its own half, through nothing', () => {
    // Each comes from the side of the half it picks (so the two don't meet on the way).
    const npcs: NpcState[] = [];
    for (let i = 0; i < 2; i++) {
      const plan = (x: number) => {
        const npc = seatedRig({ position: { x, z: 2.5 }, pathLength: 0 });
        expect(planSeat(npc, nav, seats, seeded(2), [...npcs, npc])).toBe(true);
        return npc;
      };
      const first = plan(-2.5);
      npcs.push(Math.sign(first.seat!.x) < 0 ? first : plan(2.5));
    }
    const random = seeded(5);
    const sat: Array<{ seatX: number; x: number; facing: number } | null> = [null, null];
    for (let t = 0; t < 20 && sat.some((one) => one === null); t += FRAME) {
      stepNpcs(npcs, FRAME, nav, 0, random, seats);
      npcs.forEach((npc, i) => {
        const { x, z } = npc.position;
        for (const blocker of [box, ...tables]) expect(gapTo(blocker, x, z)).toBeGreaterThan(NPC_RADIUS - 0.02);
        // Only into the bed's footprint to sit, from its side.
        if (npc.mode === 'walk' || npc.mode === 'pause') expect(gapTo(bed, x, z)).toBeGreaterThan(NPC_RADIUS - 0.02);
        if (npc.mode === 'seated' && !sat[i]) sat[i] = { seatX: npc.seat!.x, x, facing: npc.group.rotation.y };
      });
    }
    expect(sat.every((one) => one !== null)).toBe(true);
    expect(sat.map((one) => Math.sign(one!.seatX)).sort()).toEqual([-1, 1]);
    for (const one of sat) {
      // Facing out of its side, the feet beside the bed.
      expect(Math.abs(Math.sin(one!.facing))).toBeCloseTo(1, 3);
      expect(Math.abs(one!.x)).toBeGreaterThan(0.8 - 0.3);
    }
  });
});

describe('rigged walkers on a furnished floor', () => {
  const wall: InteriorWall = { id: 'w', x1: 0, z1: -4, x2: 0, z2: 4 };
  const door = { ...furniture('door', 'door', 0, 2, 0.9, 0.12), height: 2.05 };
  const sofa = furniture('sofa', 'sofa', -2, -1, 2, 0.9);
  const table = furniture('table', 'table', 2, -1.5, 1.4, 0.8, Math.PI / 5);
  const chair = furniture('chair', 'chair', 2.5, 0.2, 0.5, 0.5, Math.PI / 2);
  const stairs = furniture('stairs', 'stairs', 2.6, 2, 1.2, 2);
  const items = [door, sofa, table, chair, stairs];
  const nav = makeNav(items, [wall]);
  const seats = seatsOf(items);

  // Deterministic and CPU-bound (10,800 frames): a busy machine only slows it,
  // so it gets more than the 5 s default (#733). A third of the run reaches
  // only one seat; the full three minutes reach the chair as well.
  it('sit only in the seat they claimed, never in other furniture, and use the seats', () => {
    const random = seeded(533);
    const npcs: NpcState[] = [];
    for (let i = 0; i < 4; i++) {
      const cell = nav.free[Math.floor(random() * nav.freeCount)]!;
      const npc = seatedRig({ position: { x: cellX(nav, cell), z: cellZ(nav, cell) }, pathLength: 0 });
      planRoute(npc, nav, random, npcs);
      npcs.push(npc);
    }
    const sat = new Set<string>();
    const slack = 0.02;
    for (let frame = 0; frame < 180 * 60; frame++) {
      stepNpcs(npcs, FRAME, nav, 0, random, seats);
      for (const npc of npcs) {
        const { x, z } = npc.position;
        const seatedIn = npc.mode !== 'walk' && npc.mode !== 'pause' && npc.mode !== 'blocked' ? npc.seat?.itemId : undefined;
        if (npc.mode === 'seated') sat.add(npc.seat!.key);
        for (const blocker of [sofa, table, chair, stairs]) {
          if (blocker.id === seatedIn) continue;
          expect(gapTo(blocker, x, z)).toBeGreaterThan(NPC_RADIUS - slack);
        }
      }
      // One sitter per seat.
      const keys = npcs.filter((npc) => npc.mode === 'seated').map((npc) => npc.seat!.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(sat.size).toBeGreaterThan(1);
  }, 30_000);
});

describe('walkers and the player (#585)', () => {
  function player(x: number, z: number, overrides: Partial<PlayerBody> = {}): PlayerBody {
    return { ...createNpcHandOff().player, present: true, x, z, ...overrides };
  }

  it('sees the player ahead as it sees another walker', () => {
    const npc = walker({}, { x: 2, z: 0 });
    expect(wayAheadBlocked(npc, [npc], player(0.6, 0.1))).toBe(true);
    expect(wayAheadBlocked(npc, [npc], player(-0.6, 0))).toBe(false);
    expect(wayAheadBlocked(npc, [npc], null)).toBe(false);
  });

  it('never walks through a player standing in its way, nor one who steps in from the side', () => {
    const random = seeded(585);
    for (const [px, pz] of [[1, 0], [0.3, 0.35]] as const) {
      const npc = walker({ position: { x: -1, z: 0 } }, { x: 2, z: 0 });
      const you = player(px, pz);
      for (let t = 0; t < 6; t += FRAME) {
        stepNpcs([npc], FRAME, OPEN, 0, random, undefined, you);
        expect(Math.hypot(npc.position.x - you.x, npc.position.z - you.z)).toBeGreaterThan(NPC_RADIUS + 0.3 - 0.06);
      }
    }
  });

  it('keeps its body where it is, with the seat it sits in', () => {
    const npc = walker({ position: { x: 1, z: -1 }, pause: 3 });
    stepNpcs([npc], FRAME, OPEN, 1.5);
    expect(npc.body.collider).toMatchObject({ cx: 1, cz: -1, bottom: 1.5 });
    expect(Number.isNaN(npc.body.seatX)).toBe(true);
  });

  it("doesn't pick a stop where the player stands", () => {
    const random = seeded(17);
    for (let trial = 0; trial < 40; trial++) {
      const npc = walker({ position: { x: -3, z: -3 }, pathLength: 0 });
      planRoute(npc, OPEN, random, [npc], player(1, 1));
      expect(Math.hypot(npc.goal.x - 1, npc.goal.z - 1)).toBeGreaterThanOrEqual(0.9);
    }
  });

  describe('seats', () => {
    const chair = furniture('chair', 'chair', 0, 0, 0.5, 0.5);
    const nav = makeNav([chair]);
    const seats = seatsOf([chair]);
    const seat = seats.get('chair:0')!;
    const sitting = () => player(seat.x, seat.z + 0.6, { seatX: seat.x, seatZ: seat.z });

    it("doesn't head for the seat the player sits in", () => {
      const npc = seatedRig({ position: { x: 0, z: 2 }, pathLength: 0 });
      expect(planSeat(npc, nav, seats, seeded(1), [npc], sitting())).toBe(false);
      expect(planSeat(npc, nav, seats, seeded(1), [npc], player(3, 3))).toBe(true);
    });

    it('gives up the seat it was heading for when the player sits in it first', () => {
      const npc = seatedRig({ position: { x: 0, z: 2 }, pathLength: 0 });
      expect(planSeat(npc, nav, seats, seeded(1))).toBe(true);
      stepNpcs([npc], FRAME, nav, 0, seeded(1), seats, sitting());
      expect(npc.seat).toBeNull();
    });

    // Probe A: the player stands on the approach point of the chair a walker sits in.
    for (const mode of ['leaveSeat', 'settle'] as const) {
      it(`a player in the way of ${mode === 'leaveSeat' ? 'getting out of' : 'getting into'} a seat holds the walker, standing still, then it steps round`, () => {
        const atSeat = { x: seat.x, z: seat.z + 0.2 };
        const npc = seatedRig(
          mode === 'leaveSeat'
            ? { seat, mode, position: { ...atSeat }, target: { x: seat.approachX, z: seat.approachZ } }
            : { seat, mode, position: { x: seat.approachX, z: seat.approachZ - 0.05 }, target: { ...atSeat } }
        );
        const you = player(mode === 'leaveSeat' ? seat.approachX : atSeat.x, mode === 'leaveSeat' ? seat.approachZ : atSeat.z - 0.05);
        if (mode === 'settle') you.z = npc.position.z - 0.35;
        const random = seeded(8);
        const held: number[] = [];
        let t = 0;
        for (; t < 6 && npc.mode !== 'pause'; t += FRAME) {
          const change = stepNpcs([npc], FRAME, nav, 0, random, seats, you);
          if (t > 0.5 && t < 2) held.push(change);
        }
        // Waiting, it stands (no walk cycle) and asks for no movement repaints.
        expect(held.length).toBeGreaterThan(0);
        expect(held.every((change) => change !== NPC_MOVED_REPAINT)).toBe(true);
        // Out within the timeout and a few strides, seat given up, clear of the player.
        expect(t).toBeLessThan(2 + 3);
        expect(npc.mode).toBe('pause');
        expect(npc.seat).toBeNull();
        expect(Math.hypot(npc.position.x - you.x, npc.position.z - you.z)).toBeGreaterThan(NPC_RADIUS + 0.3 - 0.02);
      });
    }

    it('publishes the seat it sits in, for the player to find taken', () => {
      const npc = seatedRig({ seat, mode: 'seated', pause: 30, position: { x: seat.x, z: seat.z + 0.2 } });
      stepNpcs([npc], FRAME, nav, 0, seeded(1), seats);
      expect(npc.body.seatX).toBe(seat.x);
      expect(npc.body.seatZ).toBe(seat.z);
    });
  });
});

describe('walkers with needs (#617)', () => {
  const fridge = { ...furniture('fridge', 'fridge', 2.5, -3.4, 0.7, 0.7), height: 1.8 };
  const sofa = furniture('sofa', 'sofa', -2, -3, 2, 0.9);
  const tv = { ...furniture('tv', 'tv', -2, 0.5, 1.5, 0.4, Math.PI), height: 0.5 };
  const shelf = { ...furniture('shelf', 'bookshelf', 3.4, 2, 1, 0.3, -Math.PI / 2), height: 2 };
  const items = [fridge, sofa, tv, shelf];
  const nav = makeNav(items);
  const seatList = findNpcSeats(items);
  const seats = seatsOf(items);
  const spots = findNeedSpots(items, seatList);

  /** A rigged walker standing in the middle with these needs, about to choose where to go. */
  function needy(needs: NpcState['needs']): NpcState {
    const npc = seatedRig({ position: { x: 0, z: 0 }, pathLength: 0, needs });
    const mixer = npc.anim!.mixer;
    const once = (name: string) => {
      const action = mixer.clipAction(new THREE.AnimationClip(name, 1, []));
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      return action;
    };
    npc.anim!.interact = once('interact');
    npc.anim!.pickUp = once('pick-up');
    return npc;
  }

  /** Step until `done` or `seconds` run out; the modes it went through. */
  function live(npc: NpcState, seconds: number, done: () => boolean, random = seeded(617)): Set<string> {
    const modes = new Set<string>();
    for (let t = 0; t < seconds && !done(); t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots);
      modes.add(npc.mode);
    }
    return modes;
  }

  it('a hungry walker goes to the fridge, reaches in, and is fed', () => {
    const npc = needy({ hunger: 0.05, energy: 0.9, fun: 0.9, hygiene: 1 });
    let usedFridge = false;
    let gap = Number.POSITIVE_INFINITY;
    live(npc, 30, () => {
      if (!usedFridge && npc.using === 'hunger' && npc.anim!.current === npc.anim!.interact) {
        usedFridge = true;
        gap = gapTo(fridge, npc.position.x, npc.position.z);
      }
      return usedFridge && npc.mode === 'walk';
    });
    expect(usedFridge).toBe(true);
    expect(gap).toBeLessThan(0.6);
    expect(npc.needs.hunger).toBeGreaterThan(0.5);
  });

  it('a tired walker rests in the sofa, and gets up rested', () => {
    const npc = needy({ hunger: 0.9, energy: 0.05, fun: 0.9, hygiene: 1 });
    let rested = false;
    live(npc, 60, () => {
      if (npc.mode === 'seated' && npc.using === 'energy') rested = true;
      return rested && npc.mode === 'leaveSeat';
    });
    expect(rested).toBe(true);
    expect(npc.seat?.itemId).toBe('sofa');
    expect(npc.needs.energy).toBeGreaterThan(0.9);
  });

  it('a bored walker watches the TV from the sofa facing it, or takes a book', () => {
    const uses = new Set<string>();
    for (let trial = 0; trial < 6; trial++) {
      const npc = needy({ hunger: 0.9, energy: 0.9, fun: 0.02, hygiene: 1 });
      const random = seeded(trial + 1);
      live(npc, 40, () => npc.using === 'fun' && (npc.mode === 'seated' || npc.anim!.current === npc.anim!.pickUp), random);
      expect(npc.using).toBe('fun');
      uses.add(npc.mode === 'seated' ? `seat:${npc.seat!.itemId}` : 'shelf');
    }
    expect(uses).toEqual(new Set(['seat:sofa', 'shelf']));
  });

  it('switches the TV on while watching it from the sofa, and off when it gets up (#910)', () => {
    for (let trial = 0; trial < 6; trial++) {
      const npc = needy({ hunger: 0.9, energy: 0.9, fun: 0.02, hygiene: 1 });
      const random = seeded(trial + 1);
      live(npc, 40, () => npc.using === 'fun' && (npc.mode === 'seated' || npc.anim!.current === npc.anim!.pickUp), random);
      const watched = collectWatchedTvs([npc], new Set());
      if (npc.mode !== 'seated') {
        expect(watched.size).toBe(0);
        continue;
      }
      expect([...watched]).toEqual(['tv']);
      // Hidden (its storey parked): the TV is off.
      npc.group.visible = false;
      expect(collectWatchedTvs([npc], new Set()).size).toBe(0);
      npc.group.visible = true;
      live(npc, 30, () => npc.mode === 'leaveSeat', random);
      expect(npc.mode).toBe('leaveSeat');
      expect(collectWatchedTvs([npc], new Set()).size).toBe(0);
      return;
    }
    throw new Error('nobody sat down to watch');
  });

  it('a walker watching a TV standing (no seat faces it) lights it until it walks on (#910)', () => {
    const lone = { ...furniture('tv2', 'tv', 0, 3, 1.5, 0.4, Math.PI), height: 0.5 };
    const loneItems = [lone];
    const loneNav = makeNav(loneItems);
    const loneSpots = findNeedSpots(loneItems, []);
    const npc = needy({ hunger: 1, energy: 1, fun: 0.02, hygiene: 1 });
    let lit = false;
    const random = seeded(910);
    for (let t = 0; t < 30 && !(lit && npc.mode === 'walk'); t += FRAME) {
      stepNpcs([npc], FRAME, loneNav, 0, random, new Map(), null, loneSpots);
      if (collectWatchedTvs([npc], new Set()).has('tv2')) lit = true;
    }
    expect(lit).toBe(true);
    expect(npc.mode).toBe('walk');
    expect(collectWatchedTvs([npc], new Set()).size).toBe(0);
  });

  it('stops watching when the floor is edited and no spot offers its TV from where it is (#910)', () => {
    const sofaSeat = seatList.find((seat) => seat.itemId === 'sofa')!;
    const seated = walker({ mode: 'seated', seat: sofaSeat, using: 'fun', watching: 'tv', pause: 5 });
    const standing = walker({ mode: 'pause', using: 'fun', watching: 'tv', pause: 5 });
    // As found: the sofa faces the TV; nobody stands to watch it, as a seat faces it.
    dropLostTv(seated, spots);
    expect(seated.watching).toBe('tv');
    // The TV moved behind the sofa: no seat faces it, so the sofa spot goes.
    const turned = items.map((item) => (item.id === 'tv' ? { ...item, position: { x: -2, z: -3.9 } } : item));
    const after = findNeedSpots(turned, findNpcSeats(turned));
    dropLostTv(seated, after);
    expect(seated.watching).toBeNull();
    // Deleted: nobody watches it standing either.
    const gone = items.filter((item) => item.id !== 'tv');
    dropLostTv(standing, findNeedSpots(gone, findNpcSeats(gone)));
    expect(standing.watching).toBeNull();
    // A standing watcher holding its next trip's seat still counts as standing.
    const lone = [{ ...furniture('tv', 'tv', 0, 3, 1.5, 0.4, Math.PI), height: 0.5 }];
    const ahead = walker({ mode: 'pause', using: 'fun', watching: 'tv', pause: 5, seat: sofaSeat });
    dropLostTv(ahead, findNeedSpots(lone, []));
    expect(ahead.watching).toBe('tv');
  });

  it("doesn't head for the fridge another walker stands at, or the place the player sits", () => {
    const npc = needy({ hunger: 0.05, energy: 0.05, fun: 0.9, hygiene: 1 });
    const fridgeSpot = spots.find((spot) => spot.itemId === 'fridge')!;
    const atFridge = walker({ position: { x: fridgeSpot.x, z: fridgeSpot.z }, pause: 5 });
    const sofaSpots = spots.filter((spot) => spot.itemId === 'sofa');
    const sitter = { ...createNpcHandOff().player, present: true, x: 0, z: 0 };
    for (let trial = 0; trial < 20; trial++) {
      const random = seeded(trial);
      const seatOf = sofaSpots[trial % sofaSpots.length]!.seatKey!;
      const taken = seats.get(seatOf)!;
      const you = { ...sitter, seatX: taken.x, seatZ: taken.z };
      if (planNeed(npc, nav, seats, spots, random, [npc, atFridge], you)) {
        expect(npc.seat?.key).not.toBe(seatOf);
        expect(Math.hypot(npc.goal.x - fridgeSpot.x, npc.goal.z - fridgeSpot.z)).toBeGreaterThan(0.5);
      }
    }
  });

  // Deterministic and CPU-bound (10,800 frames), like the furnished-floor run above.
  it('a household lives in the house: every need gets met, and nobody walks into anything', () => {
    const random = seeded(4617);
    const npcs: NpcState[] = [];
    for (let i = 0; i < 4; i++) {
      const cell = nav.free[Math.floor(random() * nav.freeCount)]!;
      const npc = needy({ hunger: random(), energy: random(), fun: random(), hygiene: 1 });
      npc.position = { x: cellX(nav, cell), z: cellZ(nav, cell) };
      npcs.push(npc);
    }
    const met = new Set<string>();
    const slack = 0.02;
    for (let frame = 0; frame < 180 * 60; frame++) {
      stepNpcs(npcs, FRAME, nav, 0, random, seats, null, spots);
      for (const npc of npcs) {
        if (npc.using) met.add(npc.using);
        const seatedIn = npc.mode !== 'walk' && npc.mode !== 'pause' && npc.mode !== 'blocked' ? npc.seat?.itemId : undefined;
        for (const blocker of items) {
          if (blocker.id === seatedIn) continue;
          expect(gapTo(blocker, npc.position.x, npc.position.z)).toBeGreaterThan(NPC_RADIUS - slack);
        }
      }
      const keys = npcs.filter((npc) => npc.mode === 'seated').map((npc) => npc.seat!.key);
      expect(new Set(keys).size).toBe(keys.length);
    }
    expect(met).toEqual(new Set(['hunger', 'energy', 'fun']));
  }, 30_000);

  it('leaves the whole bed to the player sitting on it', () => {
    const bed = { ...furniture('bed', 'bed', 0, -1, 2, 1.6), height: 0.6 };
    const bedItems = [bed];
    const bedNav = makeNav(bedItems);
    const bedSeats = seatsOf(bedItems);
    const bedSpots = findNeedSpots(bedItems, findNpcSeats(bedItems));
    // The player sits in the middle of the bed, 0.55 m behind the foot slots.
    const you = { ...createNpcHandOff().player, present: true, x: 0, z: 0.5, seatX: 0, seatZ: -1, bedId: 'bed' };
    for (let trial = 0; trial < 10; trial++) {
      const npc = needy({ hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
      npc.position = { x: 0, z: 2 };
      expect(planNeed(npc, bedNav, bedSeats, bedSpots, seeded(trial), [npc], you)).toBe(false);
      expect(planSeat(npc, bedNav, bedSeats, seeded(trial), [npc], you)).toBe(false);
    }
    expect(planSeat(needy({ hunger: 1, energy: 1, fun: 1, hygiene: 1 }), bedNav, bedSeats, seeded(1), [], { ...you, bedId: null, seatX: Number.NaN })).toBe(true);
  });

  it('a walker that needs a wash goes to the basin and washes (#904)', () => {
    const basin = { ...furniture('basin', 'bathroom-sink', 2, -3.5, 0.6, 0.45), height: 0.85 };
    const washItems = [basin];
    const washNav = makeNav(washItems);
    const washSpots = findNeedSpots(washItems, findNpcSeats(washItems));
    const npc = needy({ hunger: 1, energy: 1, fun: 1, hygiene: 0.05 });
    const random = seeded(904);
    let washed = false;
    for (let t = 0; t < 30 && !(washed && npc.mode === 'walk'); t += FRAME) {
      stepNpcs([npc], FRAME, washNav, 0, random, new Map(), null, washSpots);
      if (npc.using === 'hygiene' && npc.anim!.current === npc.anim!.interact) {
        washed = true;
        expect(gapTo(basin, npc.position.x, npc.position.z)).toBeLessThan(0.6);
      }
    }
    expect(washed).toBe(true);
    expect(npc.needs.hygiene).toBeGreaterThan(0.5);
  });

  it('a bored walker sits at the desk to use the computer, coming in from the side (#904)', () => {
    // The office template's desk, computer and the chair pushed in at it.
    const desk = furniture('desk', 'desk', 0, -0.8, 1.2, 0.6);
    const pc = { ...furniture('pc', 'computer', 0, -0.8, 0.5, 0.5), height: 0.5 };
    const chair = furniture('chair', 'chair', 0, 0, 0.5, 0.5, Math.PI);
    const deskItems = [desk, pc, chair];
    const deskNav = makeNav(deskItems);
    const seatList = findNpcSeats(deskItems, { isFree: (x, z) => isFreeAt(deskNav, x, z), blockers: deskNav.colliders });
    const deskSeats = new Map(seatList.map((seat) => [seat.key, seat]));
    const deskSpots = findNeedSpots(deskItems, seatList);
    expect(deskSpots.map((spot) => spot.seatKey)).toEqual(['chair:0']);
    const npc = needy({ hunger: 1, energy: 1, fun: 0.05, hygiene: 1 });
    npc.position = { x: 2, z: 2 };
    const random = seeded(904);
    for (let t = 0; t < 40 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, deskNav, 0, random, deskSeats, null, deskSpots);
    expect(npc.mode).toBe('seated');
    expect(npc.using).toBe('fun');
    expect(npc.seat?.itemId).toBe('chair');
  });

  // Deterministic and CPU-bound (7,200 frames × 3 walkers).
  it('in the kitchen template, nobody ends up inside the dining table (#904)', () => {
    const kitchen = ROOM_TEMPLATES.kitchen;
    const kitchenItems = kitchen.floors[0]!.items;
    const kitchenNav = buildNpcNav({ items: kitchenItems, interiorWalls: [], keepOut: [], roomWidth: kitchen.width, roomDepth: kitchen.height })!;
    const seatList = findNpcSeats(kitchenItems, { isFree: (x, z) => isFreeAt(kitchenNav, x, z), blockers: kitchenNav.colliders });
    const kitchenSeats = new Map(seatList.map((seat) => [seat.key, seat]));
    const kitchenSpots = findNeedSpots(kitchenItems, seatList);
    const table = kitchenItems.find((item) => item.type === 'dining-table')!;
    const random = seeded(9041);
    const npcs: NpcState[] = [];
    for (let i = 0; i < 3; i++) {
      const cell = kitchenNav.free[Math.floor(random() * kitchenNav.freeCount)]!;
      const npc = needy({ hunger: random(), energy: random(), fun: random(), hygiene: random() });
      npc.position = { x: cellX(kitchenNav, cell), z: cellZ(kitchenNav, cell) };
      npcs.push(npc);
    }
    let inside = 0;
    for (let frame = 0; frame < 120 * 60; frame++) {
      stepNpcs(npcs, FRAME, kitchenNav, 0, random, kitchenSeats, null, kitchenSpots);
      for (const npc of npcs) {
        if (Math.abs(npc.position.x - table.position!.x) < table.width / 2 - 0.05 && Math.abs(npc.position.z - table.position!.z) < table.depth / 2 - 0.05) inside += 1;
      }
    }
    expect(inside).toBe(0);
  }, 30_000);

  it('takes what it fetched from the fridge to a chair at the table and eats there, at a mealtime (#904)', () => {
    const kitchenFridge = { ...furniture('fridge', 'fridge', 2.5, -3.4, 0.7, 0.7), height: 1.8 };
    const table = { ...furniture('table', 'dining-table', -1, 1, 1.8, 1), height: 0.75 };
    // Pulled up to the long sides, entered from the side; one more across the room facing nothing.
    const chairs = [
      furniture('north', 'dining-chair', -1.4, 0.05, 0.45, 0.45, 0),
      furniture('south', 'dining-chair', -0.6, 1.95, 0.45, 0.45, Math.PI),
      furniture('lone', 'dining-chair', 3, 2.5, 0.45, 0.45, 0),
    ];
    const mealItems = [kitchenFridge, table, ...chairs];
    const mealNav = makeNav(mealItems);
    const seatList = findNpcSeats(mealItems, { isFree: (x, z) => isFreeAt(mealNav, x, z), blockers: mealNav.colliders });
    const mealSeats = new Map(seatList.map((seat) => [seat.key, seat]));
    const mealSpots = findNeedSpots(mealItems, seatList);
    expect(mealSpots.filter((spot) => spot.meal).map((spot) => spot.itemId)).toEqual(['north', 'south']);
    const run = (hour: number, seed: number) => {
      const npc = needy({ hunger: 0.05, energy: 1, fun: 1, hygiene: 1 });
      npc.position = { x: 0, z: -2 };
      const random = seeded(seed);
      let fetched = false;
      for (let t = 0; t < 60 && npc.mode !== 'seated'; t += FRAME) {
        stepNpcs([npc], FRAME, mealNav, 0, random, mealSeats, null, mealSpots, hour);
        if (npc.using === 'hunger' && npc.mode === 'pause') fetched = true;
      }
      return { npc, fetched };
    };
    for (const seed of [1, 2, 3]) {
      const { npc, fetched } = run(13, seed);
      expect(fetched).toBe(true);
      expect(npc.mode).toBe('seated');
      expect(npc.using).toBe('hunger');
      expect(['north', 'south']).toContain(npc.seat?.itemId);
    }
    // With nowhere to sit, it eats standing and goes on its way.
    const crowded = needy({ hunger: 0.05, energy: 1, fun: 1, hygiene: 1 });
    crowded.position = { x: 0, z: -2 };
    const others = ['north:0', 'south:0'].map((key) => seatedRig({ seat: mealSeats.get(key)!, mode: 'seated', pause: 100, position: { x: 3.5, z: 3.5 } }));
    const random = seeded(4);
    let sat = false;
    for (let t = 0; t < 40; t += FRAME) {
      stepNpcs([crowded, ...others], FRAME, mealNav, 0, random, mealSeats, null, mealSpots, 13);
      if (crowded.seat?.itemId === 'north' || crowded.seat?.itemId === 'south') sat = true;
    }
    expect(sat).toBe(false);
    expect(crowded.needs.hunger).toBeGreaterThan(0.5);
  });

  it("eats at tables the app lays out itself: the Dining set and the kitchen template, chairs tucked in (#904)", () => {
    // lib/furniture-sets.ts's Dining set, its table at (-1, 1), and a fridge across the room.
    const fridge = { ...furniture('fridge', 'fridge', 2.5, -3.4, 0.7, 0.7), height: 1.8 };
    const table = { ...furniture('table', 'dining-table', -1, 1, 1.8, 1), height: 0.75 };
    const set = [
      { ...furniture('w', 'dining-chair', -2.2, 1, 0.45, 0.45, Math.PI / 2), height: 0.9 },
      { ...furniture('e', 'dining-chair', 0.2, 1, 0.45, 0.45, -Math.PI / 2), height: 0.9 },
      { ...furniture('n', 'dining-chair', -1, 0.15, 0.45, 0.45, 0), height: 0.9 },
      { ...furniture('s', 'dining-chair', -1, 1.85, 0.45, 0.45, Math.PI), height: 0.9 },
    ];
    const kitchen = ROOM_TEMPLATES.kitchen;
    for (const [items, width, depth, chairs] of [
      [[fridge, table, ...set], 8, 8, ['w', 'e', 'n', 's']],
      [kitchen.floors[0]!.items, kitchen.width, kitchen.height, ['dining-chair-1', 'dining-chair-2']],
    ] as const) {
      const nav = buildNpcNav({ items: [...items], interiorWalls: [], keepOut: [], roomWidth: width, roomDepth: depth })!;
      const seatList = findNpcSeats(items, { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders });
      const seats = new Map(seatList.map((seat) => [seat.key, seat]));
      const spots = findNeedSpots(items, seatList);
      expect(spots.filter((spot) => spot.meal).map((spot) => spot.itemId).sort()).toEqual([...chairs].sort());
      // Tucked in, they are meal seats and nothing else: never a seat to rest in or to watch from.
      expect(spots.filter((spot) => !spot.meal && chairs.some((id) => id === spot.itemId))).toEqual([]);
      const resting = seatedRig({ position: { x: cellX(nav, nav.free[0]!), z: cellZ(nav, nav.free[0]!) }, pathLength: 0 });
      for (let trial = 1; trial <= 10; trial++) expect(planSeat(resting, nav, seats, seeded(trial))).toBe(false);
      for (const seed of [1, 2, 3]) {
        const npc = needy({ hunger: 0.05, energy: 1, fun: 1, hygiene: 1 });
        const start = nav.free[Math.floor(nav.freeCount / 2)]!;
        npc.position = { x: cellX(nav, start), z: cellZ(nav, start) };
        const random = seeded(seed);
        for (let t = 0; t < 60 && npc.mode !== 'seated'; t += FRAME) stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 13);
        expect(npc.mode).toBe('seated');
        expect(npc.using).toBe('hunger');
        expect(chairs).toContain(npc.seat?.itemId);
      }
    }
  });

  describe('sleeping (#907)', () => {
    const bed = { ...furniture('bed', 'bed', 0, -1, 2, 1.6), height: 0.6 };
    const single = { ...furniture('single', 'bed', -2.5, 2, 1, 2, Math.PI / 2), height: 0.6 };
    const bedItems = [bed, single];
    const bedNav = makeNav(bedItems);
    const bedSeats = seatsOf(bedItems);
    const bedSpots = findNeedSpots(bedItems, findNpcSeats(bedItems));
    const doubleSeat = bedSeats.get('bed:1')!;

    /** A walker that has just sat down on the double bed to rest. */
    function lyingDown(hour: number): NpcState {
      const npc = needy({ hunger: 1, energy: 0.2, fun: 1, hygiene: 1 });
      Object.assign(npc, { seat: doubleSeat, seeking: 'energy', mode: 'sitDown', pause: 0, position: { x: doubleSeat.x, z: doubleSeat.z } });
      stepNpcs([npc], FRAME, bedNav, 0, seeded(1), bedSeats, null, bedSpots, hour);
      return npc;
    }
    const runFor = (npc: NpcState, seconds: number, hour: number, player: PlayerBody | null = null) => {
      const random = seeded(907);
      for (let t = 0; t < seconds && npc.mode === 'seated'; t += FRAME) stepNpcs([npc], FRAME, bedNav, 0, random, bedSeats, player, bedSpots, hour);
    };

    it('a rest at night is a sleep of a minute or so; by day it is a short rest', () => {
      const night = lyingDown(3);
      expect(night).toMatchObject({ mode: 'seated', using: 'energy', asleep: true });
      expect(night.pause).toBeGreaterThanOrEqual(60);
      runFor(night, 59, 3);
      expect(night.mode).toBe('seated');
      // Capped: up within the minute and a half, though it is still night.
      runFor(night, 40, 3);
      expect(night.mode).toBe('standUp');
      expect(night.asleep).toBe(false);
      const day = lyingDown(15);
      expect(day.asleep).toBe(false);
      expect(day.pause).toBeLessThan(15);
    });

    it('gets up in the morning, and for the player who comes for the bed', () => {
      const morning = lyingDown(3);
      runFor(morning, 5, 3);
      expect(morning.mode).toBe('seated');
      runFor(morning, FRAME, 7.5);
      expect(morning.mode).toBe('standUp');
      const sleeper = lyingDown(3);
      const you = { ...createNpcHandOff().player, present: true, x: doubleSeat.x + 2.5, z: doubleSeat.z };
      runFor(sleeper, 2, 3, you);
      expect(sleeper.mode).toBe('seated');
      runFor(sleeper, FRAME, 3, { ...you, x: doubleSeat.x + 0.8 });
      expect(sleeper.mode).toBe('standUp');
    });

    it('a double bed sleeps two, a single one; nobody else gets in', () => {
      const asleepIn = (seat: NpcSeat): NpcState =>
        Object.assign(needy({ hunger: 1, energy: 1, fun: 1, hygiene: 1 }), { seat, mode: 'seated' as const, asleep: true, pause: 60 });
      const tired = () => {
        const npc = needy({ hunger: 1, energy: 0.05, fun: 1, hygiene: 1 });
        npc.position = { x: 2.5, z: 2.5 };
        return npc;
      };
      const one = asleepIn(bedSeats.get('bed:0')!);
      const npc = tired();
      // One in the double: there is room for one more.
      expect(planNeed(npc, bedNav, bedSeats, bedSpots, seeded(1), [npc, one], null, null, needBias(2))).toBe(true);
      const two = asleepIn(bedSeats.get('bed:2')!);
      const single = asleepIn(bedSeats.get('single:0')!);
      for (let trial = 0; trial < 10; trial++) {
        const next = tired();
        expect(planNeed(next, bedNav, bedSeats, bedSpots, seeded(trial), [next, one, two, single], null, null, needBias(2))).toBe(false);
        expect(planSeat(next, bedNav, bedSeats, seeded(trial), [next, one, two, single])).toBe(false);
      }
    });
  });

  it('heads for bed at night though rested, and nowhere in particular by day (#907)', () => {
    const bed = { ...furniture('bed', 'bed', 0, -1, 2, 1.6), height: 0.6 };
    const bedItems = [bed];
    const bedNav = makeNav(bedItems);
    const bedSeats = seatsOf(bedItems);
    const bedSpots = findNeedSpots(bedItems, findNpcSeats(bedItems));
    const npc = needy({ hunger: 1, energy: 1, fun: 1, hygiene: 1 });
    npc.position = { x: 2, z: 2 };
    expect(planNeed(npc, bedNav, bedSeats, bedSpots, seeded(1), [npc], null, null, needBias(14))).toBe(false);
    expect(planNeed(npc, bedNav, bedSeats, bedSpots, seeded(1), [npc], null, null, needBias(1))).toBe(true);
    expect(npc.seat?.itemId).toBe('bed');
    expect(npc.seeking).toBe('energy');
  });

  it('wanders as before while every need is met', () => {
    const npc = needy({ hunger: 1, energy: 1, fun: 1, hygiene: 1 });
    expect(planNeed(npc, nav, seats, spots, seeded(1))).toBe(false);
    expect(npc.seeking).toBeNull();
  });

  it('needs run down while it walks', () => {
    const npc = rigged({ needs: { hunger: 1, energy: 1, fun: 1, hygiene: 1 } });
    for (let frame = 0; frame < 60; frame++) stepNpcs([npc], FRAME, OPEN, 0);
    expect(npc.needs.fun).toBeLessThan(1);
    expect(npc.needs.hunger).toBeLessThan(1);
  });
});

describe('mood diamonds (#617)', () => {
  const storeyOf = (npcs: NpcState[], shown = true) => new Map([['f', { shown, outdoorsOnly: false, npcs }]]);
  const colourOf = (moods: ReturnType<typeof createWalkerMoods>, index: number) => {
    const colour = new THREE.Color();
    moods.mesh.getColorAt(index, colour);
    return colour.getHex();
  };

  it('shows one over every walker shown while a card is open, the selected one larger, and none once it closes', () => {
    const moods = createWalkerMoods(THREE as unknown as typeof import('../three/three-runtime'), new THREE.Scene());
    const happy = walker({ id: 1, needs: { hunger: 1, energy: 1, fun: 1, hygiene: 1 }, pause: 5 });
    const sad = walker({ id: 2, needs: { hunger: 0, energy: 0, fun: 0, hygiene: 0 }, pause: 5 });
    const hidden = walker({ id: 3, pause: 5 });
    hidden.group.visible = false;
    const storeys = storeyOf([happy, sad, hidden]);
    expect(drawMoods(moods, storeys, null, false)).toBe(false);
    expect(moods.mesh.count).toBe(0);
    expect(drawMoods(moods, storeys, 2, false)).toBe(true);
    expect(moods.mesh.count).toBe(2);
    expect(colourOf(moods, 0)).toBe(moodColour(1));
    expect(colourOf(moods, 1)).toBe(moodColour(0));
    const scaleOf = (index: number) => {
      const matrix = new THREE.Matrix4();
      moods.mesh.getMatrixAt(index, matrix);
      return matrix.elements[0]!;
    };
    // The miserable one is smaller, the selected one larger: selected and miserable.
    expect(scaleOf(0)).toBeCloseTo(1);
    expect(scaleOf(1)).toBeCloseTo(moodSize(0) * 1.35);
    drawMoods(moods, storeys, 1, false);
    expect(scaleOf(0)).toBeCloseTo(1.35);
    expect(scaleOf(1)).toBeCloseTo(moodSize(0));
    drawMoods(moods, storeys, 2, false);
    // Unchanged: nothing to repaint.
    expect(drawMoods(moods, storeys, 2, false)).toBe(false);
    // A photo or a walk hides them; closing the card too.
    expect(drawMoods(moods, storeys, 2, true)).toBe(true);
    expect(moods.mesh.count).toBe(0);
    drawMoods(moods, storeys, 2, false);
    expect(drawMoods(moods, storeys, null, false)).toBe(true);
    expect(moods.mesh.count).toBe(0);
  });

  it('none over a parked storey, nor over a walker whose bubble shows', () => {
    const moods = createWalkerMoods(THREE as unknown as typeof import('../three/three-runtime'), new THREE.Scene());
    const npc = walker({ id: 1, pause: 5 });
    drawMoods(moods, storeyOf([npc], false), 1, false);
    expect(moods.mesh.count).toBe(0);
    const atlas: NeedBubbleAtlas = {
      textures: { hunger: new THREE.Texture(), energy: new THREE.Texture(), fun: new THREE.Texture(), hygiene: new THREE.Texture() },
      hidden: false,
      dispose: () => {},
    };
    const bubble = buildNeedBubble(THREE as unknown as typeof import('../three/three-runtime'), atlas);
    bubble.sprite.visible = true;
    const thinking = walker({ id: 2, pause: 5, bubble });
    drawMoods(moods, storeyOf([npc, thinking]), 1, false);
    expect(moods.mesh.count).toBe(1);
  });

  const heightOf = (moods: ReturnType<typeof createWalkerMoods>, index: number) => {
    const matrix = new THREE.Matrix4();
    moods.mesh.getMatrixAt(index, matrix);
    return matrix.elements[13]!;
  };

  it('sits lower over a sitter than over a walker standing, but only once down in the seat', () => {
    const moods = createWalkerMoods(THREE as unknown as typeof import('../three/three-runtime'), new THREE.Scene());
    const standing = walker({ id: 1, pause: 5 });
    const sitting = walker({ id: 2, pause: 5, mode: 'seated' });
    const sittingDown = walker({ id: 3, pause: 5, mode: 'sitDown' });
    const turning = walker({ id: 4, pause: 5, mode: 'turn' });
    const leaving = walker({ id: 5, pause: 5, mode: 'leaveSeat' });
    drawMoods(moods, storeyOf([standing, sitting, sittingDown, turning, leaving]), 1, false);
    expect(heightOf(moods, 1)).toBeLessThan(heightOf(moods, 0));
    expect(heightOf(moods, 2)).toBe(heightOf(moods, 1));
    expect(heightOf(moods, 3)).toBe(heightOf(moods, 0));
    expect(heightOf(moods, 4)).toBe(heightOf(moods, 0));
    expect(heightOf(moods, 0)).toBeGreaterThan(1.9);
  });

  it('keeps under a low ceiling indoors', () => {
    const moods = createWalkerMoods(THREE as unknown as typeof import('../three/three-runtime'), new THREE.Scene());
    const npc = walker({ id: 1, pause: 5 });
    drawMoods(moods, new Map([['f', { shown: true, outdoorsOnly: false, npcs: [npc], moodCeilingY: 1.9 }]]), 1, false);
    expect(heightOf(moods, 0)).toBeCloseTo(1.9);
    drawMoods(moods, new Map([['f', { shown: true, outdoorsOnly: false, npcs: [npc], moodCeilingY: 5 }]]), 1, false);
    expect(heightOf(moods, 0)).toBeGreaterThan(1.9);
    expect(heightOf(moods, 0)).toBeLessThan(5);
  });
});

describe('need bubbles in the step (#906)', () => {
  // The atlas's views without a canvas (node has no document).
  const atlasOf = (): NeedBubbleAtlas => ({
    textures: { hunger: new THREE.Texture(), energy: new THREE.Texture(), fun: new THREE.Texture(), hygiene: new THREE.Texture() },
    hidden: false,
    dispose: () => {},
  });
  const bubbled = (overrides: Partial<NpcState>, to?: { x: number; z: number }) => {
    const atlas = atlasOf();
    const bubble = buildNeedBubble(THREE as unknown as typeof import('../three/three-runtime'), atlas);
    const npc = walker({ ...overrides, bubble }, to);
    npc.group.add(bubble.sprite);
    return { npc, bubble, atlas };
  };
  const ALL_STRANDED = 0b1111;

  it('a walker standing still repaints once when its bubble shows, and once when it goes', () => {
    const { npc, bubble, atlas } = bubbled({ pause: 30, needs: { hunger: 0.21, energy: 1, fun: 1, hygiene: 1 }, stranded: ALL_STRANDED });
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_STILL);
    // A couple of seconds later hunger is under a fifth, and nothing it can reach meets it.
    let changes = 0;
    for (let t = 0; t < 3; t += FRAME) if (stepNpcs([npc], FRAME, OPEN, 0) !== NPC_STILL) changes += 1;
    expect(bubble.sprite.visible).toBe(true);
    expect(bubble.sprite.material.map).toBe(atlas.textures.hunger);
    expect(changes).toBe(1);
    // Fed: the bubble goes, with one more repaint.
    npc.needs.hunger = 1;
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_REPAINT);
    expect(bubble.sprite.visible).toBe(false);
    expect(stepNpcs([npc], FRAME, OPEN, 0)).toBe(NPC_STILL);
  });

  it('at a stop it works out what it can reach: a fridge across the room means no bubble', () => {
    const fridge = { ...furniture('fridge', 'fridge', 3, -3, 0.7, 0.7), height: 1.8 };
    const items = [fridge];
    const nav = makeNav(items);
    const spots = findNeedSpots(items, findNpcSeats(items));
    const hungry = { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 };
    // Arriving at the end of its route, with the fridge on the floor.
    const fed = bubbled({ needs: { ...hungry } }, { x: 0.05, z: 0 });
    stepNpcs([fed.npc], FRAME, nav, 0, seeded(1), new Map(), null, spots);
    expect(fed.npc.stranded! & 0b0001).toBe(0);
    expect(fed.bubble.sprite.visible).toBe(false);
    // The same walker on a floor with nothing to eat says so.
    const empty = bubbled({ needs: { ...hungry } }, { x: 0.05, z: 0 });
    stepNpcs([empty.npc], FRAME, nav, 0, seeded(1), new Map(), null, []);
    expect(empty.npc.stranded! & 0b0001).toBe(1);
    expect(empty.bubble.sprite.visible).toBe(true);
  });

  it('no bubble while asleep or using something; lower over a sitter; none in photo mode', () => {
    const asleep = bubbled({ pause: 30, mode: 'seated', asleep: true, using: 'energy', needs: { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 }, stranded: ALL_STRANDED });
    stepNpcs([asleep.npc], FRAME, OPEN, 0);
    expect(asleep.bubble.sprite.visible).toBe(false);
    const sitter = bubbled({ pause: 30, mode: 'seated', needs: { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 }, stranded: ALL_STRANDED });
    stepNpcs([sitter.npc], FRAME, OPEN, 0);
    expect(sitter.bubble.sprite.visible).toBe(true);
    const standing = bubbled({ pause: 30, needs: { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 }, stranded: ALL_STRANDED });
    stepNpcs([standing.npc], FRAME, OPEN, 0);
    expect(sitter.bubble.sprite.position.y).toBeLessThan(standing.bubble.sprite.position.y - 0.3);
    standing.atlas.hidden = true;
    expect(stepNpcs([standing.npc], FRAME, OPEN, 0)).toBe(NPC_REPAINT);
    expect(standing.bubble.sprite.visible).toBe(false);
  });
});

describe('walkerSun (#670)', () => {
  it('follows the sun light: longer at 18:00 than 16:00, gone at night, weaker under cloud', () => {
    const four = walkerSun(16, 'clear');
    const six = walkerSun(18, 'clear');
    expect(walkerSun(12, 'clear').strength).toBeCloseTo(1, 6);
    expect(four.strength).toBeGreaterThan(0.6);
    // A low sun: longer, paler.
    expect(six.length).toBeGreaterThan(four.length);
    expect(six.strength).toBeLessThan(four.strength);
    expect(walkerSun(23, 'clear').strength).toBe(0);
    expect(walkerSun(Number.NaN, 'clear').strength).toBe(0);
    expect(walkerSun(16, 'rain').strength).toBeLessThan(four.strength);
    // Afternoon sun in the west (+x): the streak runs east (-x).
    expect(Math.sin(four.yaw)).toBeLessThan(0);
  });
});

describe('children sit on the cushions (#1197 review)', () => {
  // Every seat of the catalogue, placed alone.
  const seats = FURNITURE_CATALOG.filter((entry) => isNpcSeat(entry)).flatMap((entry, i) =>
    findNpcSeats([{ ...entry, id: `s${i}`, position: { x: 0, z: 0 }, rotation: 0 } as FurnitureItem]).map((seat) => ({ type: entry.type, seat }))
  );

  it('lifts a child to the top of every seat, cushions included: the thighs rest on it, never in it', () => {
    expect(seats.some(({ seat }) => (seat.sink ?? 0) > 0)).toBe(true);
    for (const [name, seated] of Object.entries(CHILD_SEATED)) {
      for (const scale of [0.8, 0.9, 1]) {
        const child = { scale, anim: { sitSurfaceHeight: seated.sitSurfaceHeight, child: true } as NonNullable<Parameters<typeof sitLift>[0]['anim']> };
        for (const { type, seat } of seats) {
          const thighs = sitLift(child, seat) + seated.sitSurfaceHeight * scale;
          expect(thighs, `${name} ${scale} ${type}`).toBeGreaterThanOrEqual(seat.seatHeight - 1e-9);
          expect(thighs, `${name} ${scale} ${type}`).toBeLessThan(seat.seatHeight + 0.01);
        }
      }
    }
  });

  it('still sinks a grown-up into the cushions, so the feet reach the floor', () => {
    const adult = { scale: 1, anim: { sitSurfaceHeight: PERSON_MEASURES.female.sitSurfaceHeight } as NonNullable<Parameters<typeof sitLift>[0]['anim']> };
    const sofa = seats.find(({ seat }) => (seat.sink ?? 0) > 0)!.seat;
    expect(sitLift(adult, sofa) + PERSON_MEASURES.female.sitSurfaceHeight).toBeLessThan(sofa.seatHeight);
  });
});

describe('a child whose body is still coming (#1197 review)', () => {
  const model = (names: string[]) => ({ bodies: names.map((name) => ({ name })) }) as unknown as Parameters<typeof childStillComing>[0];

  it('waits for its own body: never drawn as a grown-up who shrinks', () => {
    expect(childStillComing(model(['female', 'male']), 'girl')).toBe(true);
    expect(childStillComing(model(['female', 'male', 'girl', 'boy']), 'girl')).toBe(false);
    // Grown-ups, and walkers with no model (drawn plain), never wait.
    expect(childStillComing(model(['female']), 'pilot')).toBe(false);
    expect(childStillComing(null, 'girl')).toBe(false);
  });

  it('comes in at the door once its body is in, or as a stand-in when the file failed', () => {
    const scene = new THREE.Scene();
    const stage = { THREE: THREE as unknown as typeof import('../three/three-runtime'), scene, people: null, bubbles: null, moods: null, contacts: null, props: null, nextSeed: 0 };
    const storey = { npcs: [] as NpcState[], nav: OPEN, floorY: 0, index: 0, shown: true, outdoorsOnly: false, latecomers: [{ wear: 'girl', scale: 0.85, x: 0, z: -3 }] };
    const storeys = new Map([['ground', storey]]) as unknown as Parameters<typeof admitLatecomers>[0];
    const stages = stage as unknown as Parameters<typeof admitLatecomers>[1];
    expect(admitLatecomers(storeys, stages, model(['female', 'male']), false)).toBe(false);
    expect(storey.npcs).toHaveLength(0);
    expect(storey.latecomers).toHaveLength(1);
    expect(admitLatecomers(storeys, stages, null, true)).toBe(true);
    expect(storey.latecomers).toHaveLength(0);
    expect(storey.npcs).toHaveLength(1);
    const [child] = storey.npcs;
    expect(Math.hypot(child!.position.x, child!.position.z + 3)).toBeLessThan(0.5);
    // Its age's size.
    expect(child!.scale).toBe(0.85);
    expect(child!.group.visible).toBe(true);
  });
});
