import { describe, expect, it } from 'vitest';
import { buildNpcNav, isFreeAt, seatGround } from './npc-path';
import { type SeatGround, findNpcSeats, isNpcSeat } from './npc-seats';
import { HIPS_FROM_BACKREST, SEAT_FRONT_REACH, SIT_FEET_FORWARD } from './person-measures';
import { UPHOLSTERED_BASE_FRONT } from './seat-surface';
import type { FurnitureItem, InteriorWall } from './types';

function seat(overrides: Partial<FurnitureItem>): FurnitureItem {
  return {
    id: 's',
    type: 'chair',
    name: 'Chair',
    width: 0.5,
    depth: 0.5,
    height: 0.8,
    color: '#000',
    icon: '',
    position: { x: 0, z: 0 },
    rotation: 0,
    ...overrides,
  };
}

function unplaced(): FurnitureItem {
  const { position: _position, ...rest } = seat({});
  return rest;
}

describe('findNpcSeats', () => {
  it('knows a seat with a table or a desk top in front, and one with only a computer or a TV (review of #1194)', () => {
    const chair = seat({ id: 'c', position: { x: 0, z: -0.55 }, rotation: Math.PI });
    const desk = seat({ id: 'd', type: 'desk', name: 'Desk', width: 1.2, depth: 0.6, height: 0.75, position: { x: 0, z: -1.4 } });
    expect(findNpcSeats([chair, desk])[0]!.atTop).toBe(true);
    const sofa = seat({ id: 'f', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: 0 } });
    const computer = seat({ id: 'p', type: 'computer', name: 'Computer', width: 0.5, depth: 0.5, height: 0.5, position: { x: 0, z: 0.9 } });
    expect(findNpcSeats([sofa, computer]).every((slot) => slot.atTop === undefined)).toBe(true);
  });

  it('puts a chair seat in front of the backrest, facing +z, with the approach outside the footprint', () => {
    const [only] = findNpcSeats([seat({})]);
    expect(only).toMatchObject({ key: 's:0', rotation: 0, seatHeight: 0.8 * 0.55 });
    // The buttocks against the backrest's inner face, 0.4 d behind the centre.
    expect(only!.z).toBeCloseTo(-0.4 * 0.5 + HIPS_FROM_BACKREST, 6);
    expect(only!.approachZ).toBeGreaterThan(0.25 + 0.3);
    expect(only!.approachX).toBeCloseTo(0);
  });

  it('turns with the item', () => {
    const [only] = findNpcSeats([seat({ rotation: Math.PI / 2 })]);
    // A quarter turn points local +z along world +x.
    expect(only!.approachX).toBeGreaterThan(0.5);
    expect(only!.approachZ).toBeCloseTo(0);
  });

  it('gives a sofa a slot per sitter along its width', () => {
    const slots = findNpcSeats([seat({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9 })]);
    expect(slots.map((s) => s.key)).toEqual(['sofa:0', 'sofa:1', 'sofa:2']);
    expect(slots[0]!.x).toBeLessThan(slots[2]!.x);
  });

  it('sits on the end of a bed, away from the headboard (#617)', () => {
    const slots = findNpcSeats([seat({ id: 'bed', type: 'bed', width: 2, depth: 1.6, height: 0.6 })]);
    expect(slots.map((s) => s.itemType)).toEqual(['bed', 'bed', 'bed']);
    expect(slots[0]!.z).toBeCloseTo(0.8 - 0.25);
    expect(slots[0]!.approachZ).toBeGreaterThan(0.8);
  });

  it('skips corner sofas, unplaced seats and things that are not seats', () => {
    expect(isNpcSeat({ type: 'sofa', sofaShape: 'L-shape' })).toBe(false);
    expect(findNpcSeats([unplaced(), seat({ type: 'table' })])).toEqual([]);
  });

  it('sits on a sofa or an armchair near enough its front for the shins to clear the upholstered base', () => {
    for (const [type, depth, frontShare, backShare] of [['sofa', 0.9, UPHOLSTERED_BASE_FRONT, -0.325], ['armchair', 0.9, UPHOLSTERED_BASE_FRONT, -0.32], ['sofa', 0.6, UPHOLSTERED_BASE_FRONT, -0.325]] as const) {
      const [found] = findNpcSeats([seat({ type, width: 1, depth, height: 0.85 })]);
      const front = depth * frontShare;
      // Never further back than the reach, nor in front of the backrest's own spot.
      expect(front - found!.z).toBeLessThanOrEqual(SEAT_FRONT_REACH + 1e-9);
      expect(found!.z).toBeGreaterThanOrEqual(depth * backShare + HIPS_FROM_BACKREST - 1e-9);
    }
    // A shallow sofa still sits against its backrest.
    const [shallow] = findNpcSeats([seat({ type: 'sofa', width: 1, depth: 0.6, height: 0.85 })]);
    expect(shallow!.z).toBeCloseTo(Math.max(0.6 * -0.325 + HIPS_FROM_BACKREST, 0.6 * UPHOLSTERED_BASE_FRONT - SEAT_FRONT_REACH), 9);
  });

  describe('a chair pushed in (#904)', () => {
    const item = (id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0): FurnitureItem =>
      seat({ id, type, name: id, width, depth, height: type.includes('chair') ? 0.9 : 0.75, position: { x, z }, rotation });
    /** The storey's nav, as the walkers' hook hands it over. */
    function ground(items: FurnitureItem[], walls: InteriorWall[] = []): SeatGround {
      const nav = buildNpcNav({ items, interiorWalls: walls, keepOut: [], roomWidth: 8, roomDepth: 8 })!;
      return { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders };
    }
    const seatsAt = (items: FurnitureItem[], walls: InteriorWall[] = []) => findNpcSeats(items, ground(items, walls));
    const frontOf = (items: FurnitureItem[], id: string) => findNpcSeats(items).find((found) => found.itemId === id)!;

    it('at a desk, is entered from the side, the walk in clear of the desk', () => {
      // The office template: the chair a little out from the desk, facing it.
      const items = [item('desk', 'desk', 0, -0.8, 1.2, 0.6), item('chair', 'chair', 0, 0, 0.5, 0.5, Math.PI)];
      const [chair] = seatsAt(items);
      // Its front (−z) is under the desk; facing −z, its right is −x.
      expect(chair!.approachX).toBeCloseTo(-(0.25 + 0.35));
      expect(chair!.approachZ).toBeCloseTo(0);
    });

    it('comes in from behind when both sides are blocked too', () => {
      const items = [
        item('desk', 'desk', 0, -0.8, 1.2, 0.6),
        item('chair', 'chair', 0, 0, 0.5, 0.5, Math.PI),
        item('left', 'bookshelf', -0.8, 0, 0.6, 0.6),
        item('right', 'bookshelf', 0.8, 0, 0.6, 0.6),
      ];
      const chair = seatsAt(items).find((found) => found.itemId === 'chair')!;
      expect(chair.approachX).toBeCloseTo(0);
      expect(chair.approachZ).toBeCloseTo(0.25 + 0.35);
    });

    /** Whether a walker can stand at the seat's approach point. */
    const standable = (items: FurnitureItem[], found: { approachX: number; approachZ: number }) => ground(items).isFree(found.approachX, found.approachZ);

    it('tucked in at both ends of a table (the kitchen template), is pulled out to eat, from behind: a meal seat only', () => {
      const items = [
        item('table', 'dining-table', 0, 0.6, 1.8, 1.0),
        item('c1', 'dining-chair', -0.7, 0.6, 0.45, 0.45, Math.PI / 2),
        item('c2', 'dining-chair', 0.7, 0.6, 0.45, 0.45, -Math.PI / 2),
      ];
      const seats = seatsAt(items);
      for (const [id, sign] of [['c1', -1], ['c2', 1]] as const) {
        const found = seats.find((candidate) => candidate.itemId === id)!;
        expect(found.mealOnly).toBe(true);
        expect(standable(items, found)).toBe(true);
        // Its sides are along the table: it comes in from behind.
        expect(found.approachX).toBeCloseTo(sign * (0.7 + 0.225 + 0.35));
        expect(found.approachZ).toBeCloseTo(0.6);
        // The hips stay on the chair.
        expect([found.x, found.z]).toEqual([frontOf(items, id).x, frontOf(items, id).z]);
      }
    });

    it('at a table, the feet stand clear of the top; the hips still land against the backrest', () => {
      // lib/furniture-sets.ts: the Dining set's table and its west and east chairs.
      const items = [item('table', 'dining-table', 0, 0, 1.8, 1.0), item('w', 'dining-chair', -1.2, 0, 0.45, 0.45, Math.PI / 2), item('e', 'dining-chair', 1.2, 0, 0.45, 0.45, -Math.PI / 2)];
      for (const found of seatsAt(items).filter((candidate) => candidate.itemId !== 'table')) {
        // The hips: the backrest's inner face (0.4 d behind the chair's centre) plus HIPS_FROM_BACKREST.
        expect(Math.abs(found.x)).toBeCloseTo(1.2 - (-0.4 * 0.45 + HIPS_FROM_BACKREST), 6);
        // Less room than the thigh wants, and the stand point 16 cm short of the table's end.
        expect(found.standRoom).toBeLessThan(SIT_FEET_FORWARD);
        const feet = Math.abs(found.x) - found.standRoom!;
        expect(feet).toBeGreaterThanOrEqual(0.9 + 0.16 - 1e-9);
        expect(feet).toBeLessThan(0.9 + 0.16 + 0.021);
      }
    });

    it('a chair near a table with a free side way in stays a seat to rest on', () => {
      for (const z of [-0.9, -0.95]) {
        // The table's edge 0.15 or 0.2 m in front of the chair's: the side is free, as on main.
        const items = [item('table', 'dining-table', 0, 0, 1.8, 1.0), item('chair', 'chair', 0, z, 0.5, 0.5)];
        const found = seatsAt(items).find((candidate) => candidate.itemId === 'chair')!;
        expect(found.mealOnly).toBeUndefined();
        expect(found.approachX).not.toBeCloseTo(0);
        // It stands clear of the top to sit down.
        expect(found.z + found.standRoom!).toBeLessThanOrEqual(-0.5 - 0.16 + 1e-9);
      }
      // Pushed in closer (its way-in test point within 0.1 m of the top), it is tucked in: a meal seat.
      const tucked = [item('table', 'dining-table', 0, 0, 1.8, 1.0), item('chair', 'chair', 0, -0.8, 0.5, 0.5)];
      expect(seatsAt(tucked).find((candidate) => candidate.itemId === 'chair')!.mealOnly).toBe(true);
    });

    it('a chair facing an outer wall: the stand point keeps clear of the wall', () => {
      // A 3 × 3 m room: the wall's inner face at z = 1.5.
      const items = [item('chair', 'chair', 0, 1.05, 0.5, 0.5)];
      const nav = buildNpcNav({ items, interiorWalls: [], keepOut: [], roomWidth: 3, roomDepth: 3 })!;
      const [found] = findNpcSeats(items, seatGround(nav));
      expect(found!.standRoom).toBeDefined();
      expect(found!.z + found!.standRoom!).toBeLessThanOrEqual(1.5 - 0.16 + 1e-9);
      expect(found!.z + found!.standRoom!).toBeGreaterThan(1.5 - 0.16 - 0.021);
    });

    it('a bed with a blanket box at its foot, or its foot at a partition, still sleeps; an armchair at an ottoman is still a seat', () => {
      const bed = (rotation = 0) => seat({ id: 'bed', type: 'bed', name: 'bed', width: 1.6, depth: 2.1, height: 0.6, position: { x: 0, z: 0 }, rotation });
      const box = item('box', 'blanket-box', 0, 1.05 + 0.225, 0.9, 0.45);
      const boxed = seatsAt([bed(), box]).filter((found) => found.itemId === 'bed');
      const free = seatsAt([bed()]).filter((found) => found.itemId === 'bed').length;
      expect(free).toBeGreaterThan(0);
      expect(boxed).toHaveLength(free);
      // #1206: got into from the side, with full room to stand.
      for (const found of boxed) expect(found.standRoom).toBeUndefined();
      const wall: InteriorWall = { id: 'w', x1: -2, z1: 1.1, x2: 2, z2: 1.1 };
      expect(seatsAt([bed()], [wall]).filter((found) => found.itemId === 'bed')).toHaveLength(free);
      const chair = item('arm', 'armchair', 0, 0, 0.9, 0.85);
      const ottoman = item('ott', 'ottoman', 0, 0.425 + 0.3, 0.6, 0.6);
      const found = seatsAt([chair, ottoman]).find((candidate) => candidate.itemId === 'arm');
      expect(found).toBeDefined();
      expect(found!.standRoom!).toBeGreaterThan(0);
    });

    describe('a bed with its foot blocked is got into from the side (#1206)', () => {
      const bed = (width: number, x = 0) => seat({ id: 'bed', type: 'bed', name: 'bed', width, depth: 2.1, height: 0.6, position: { x, z: 0 } });
      const box = item('box', 'blanket-box', 0, 1.05 + 0.225, 0.9, 0.45);
      const ofBed = (items: FurnitureItem[], walls: InteriorWall[] = []) => seatsAt(items, walls).filter((found) => found.itemId === 'bed');
      /** The seat's facing as a unit vector. */
      const facing = (found: { rotation: number }) => ({ x: Math.sin(found.rotation), z: Math.cos(found.rotation) });

      it('a single bed: the walker stands beside it and sits on the edge, facing out, full room to stand', () => {
        const [found, ...rest] = ofBed([bed(0.9), box]);
        expect(rest).toHaveLength(0);
        expect(found!.standRoom).toBeUndefined();
        // On the edge, BED_EDGE (0.25) in, facing away from the bed.
        expect(Math.abs(found!.x)).toBeCloseTo(0.45 - 0.25, 6);
        expect(facing(found!).x * Math.sign(found!.x)).toBeCloseTo(1, 6);
        expect(Math.abs(found!.approachX)).toBeCloseTo(0.45 + 0.35, 6);
        // In the middle half of the bed's length, clear of the head's bedside tables.
        expect(found!.z).toBeGreaterThanOrEqual(0);
        expect(found!.z).toBeLessThan(0.5);
        expect(ground([bed(0.9), box]).isFree(found!.approachX, found!.approachZ)).toBe(true);
      });

      it('a double bed: one sleeper on each side, each on its own half', () => {
        const found = ofBed([bed(1.6), box]);
        expect(found.map((one) => one.key)).toEqual(['bed:0', 'bed:1']);
        expect(found[0]!.x).toBeLessThan(0);
        expect(found[1]!.x).toBeGreaterThan(0);
        for (const one of found) expect(one.places).toBe(2);
      });

      it('a double bed against a wall uses the free side for both, a slot apart', () => {
        // The +x side at a partition 0.1 m off the bed's edge.
        const wall: InteriorWall = { id: 'w', x1: 0.9, z1: -2, x2: 0.9, z2: 2 };
        const found = ofBed([bed(1.6), box], [wall]);
        expect(found).toHaveLength(2);
        for (const one of found) {
          expect(one.x).toBeLessThan(0);
          expect(facing(one).x).toBeCloseTo(-1, 6);
          expect(one.standRoom).toBeUndefined();
        }
        expect(Math.abs(found[0]!.z - found[1]!.z)).toBeGreaterThanOrEqual(0.65 - 1e-9);
      });

      it('a bed with its foot free is sat on at the end, as before; with nowhere free beside it too, the end it is', () => {
        const free = ofBed([bed(1.6)]);
        for (const one of free) expect(one.rotation).toBe(0);
        const walls: InteriorWall[] = [
          { id: 'a', x1: 0.9, z1: -2, x2: 0.9, z2: 2 },
          { id: 'b', x1: -0.9, z1: -2, x2: -0.9, z2: 2 },
        ];
        const boxedIn = ofBed([bed(1.6), box], walls);
        expect(boxedIn.length).toBeGreaterThan(0);
        for (const one of boxedIn) expect(one.rotation).toBe(0);
      });

      it('turns with the bed', () => {
        const turned = seat({ id: 'bed', type: 'bed', name: 'bed', width: 0.9, depth: 2.1, height: 0.6, position: { x: 0, z: 0 }, rotation: Math.PI / 2 });
        // The foot at +x, the box there.
        const atFoot = item('box', 'blanket-box', 1.05 + 0.225, 0, 0.9, 0.45, Math.PI / 2);
        const [found] = ofBed([turned, atFoot]);
        expect(Math.abs(found!.approachZ)).toBeCloseTo(0.45 + 0.35, 6);
        expect(Math.abs(facing(found!).z)).toBeCloseTo(1, 6);
      });
    });

    it('a chair pulled in at a table with no room in front stands its walker just clear of its seat', () => {
      // The garden dining set of the career's move-in test: the chair's hips within 16 cm of the table.
      const items = [item('lt', 'table', 0, 7.5 - 7, 1.2, 0.8), item('l1', 'dining-chair', 0, 6.95 - 7, 0.45, 0.5)];
      const found = seatsAt(items).find((candidate) => candidate.itemId === 'l1')!;
      // On its front edge plus 5 cm, never on the seat.
      expect(found.z + found.standRoom!).toBeCloseTo(-0.05 + 0.25 + 0.05, 9);
    });

    it("the Dining set's four chairs, as the set lays them out, are all meal seats with a way in", () => {
      // lib/furniture-sets.ts: the table at the set's origin, the chairs at its offsets.
      const at = { x: 0.5, z: -0.4 };
      const items = [item('table', 'dining-table', at.x, at.z, 1.8, 1.0)];
      for (const [id, x, z, rotation] of [['w', -1.2, 0, Math.PI / 2], ['e', 1.2, 0, -Math.PI / 2], ['n', 0, -0.85, 0], ['s', 0, 0.85, Math.PI]] as const) {
        items.push(item(id, 'dining-chair', at.x + x, at.z + z, 0.45, 0.45, rotation));
      }
      const seats = seatsAt(items);
      for (const id of ['w', 'e', 'n', 's']) {
        const found = seats.find((candidate) => candidate.itemId === id)!;
        expect(found.mealOnly).toBe(true);
        expect(standable(items, found)).toBe(true);
      }
    });

    it('three along one side of a table: the ends from their sides, the middle one from behind', () => {
      const items = [item('table', 'dining-table', 0, 0.3, 1.8, 1.0)];
      for (const [id, x] of [['a', -0.6], ['b', 0], ['c', 0.6]] as const) items.push(item(id, 'dining-chair', x, 0.85, 0.45, 0.45, Math.PI));
      const seats = seatsAt(items);
      for (const id of ['a', 'b', 'c']) {
        const found = seats.find((candidate) => candidate.itemId === id)!;
        expect(found.mealOnly).toBe(true);
        expect(standable(items, found)).toBe(true);
      }
      expect(seats.find((found) => found.itemId === 'b')!.approachX).toBeCloseTo(0);
      expect(seats.find((found) => found.itemId === 'b')!.approachZ).toBeCloseTo(0.85 + 0.225 + 0.35);
    });

    it('a chair tucked under something that is not a table, or a table it does not face, keeps its blocked front', () => {
      // Under a counter: no meal there, and nowhere to stand to sit down (the
      // hips are under the top): no seat at all.
      const counter = [item('counter', 'counter', 0, -0.3, 1.2, 0.6), item('chair', 'chair', 0, 0, 0.45, 0.45, Math.PI)];
      expect(seatsAt(counter).find((candidate) => candidate.itemId === 'chair')).toBeUndefined();
      // Pulled out a little, its front still blocked: a seat with no meal, its blocked front kept.
      const near = [item('counter', 'counter', 0, -0.62, 1.2, 0.6), item('chair', 'chair', 0, 0, 0.45, 0.45, Math.PI)];
      const found = seatsAt(near).find((candidate) => candidate.itemId === 'chair')!;
      expect(found.mealOnly).toBeUndefined();
      expect([found.approachX, found.approachZ]).toEqual([frontOf(near, 'chair').approachX, frontOf(near, 'chair').approachZ]);
      // Backed into a table: a blocked front it faces away from.
      const backed = [item('table', 'dining-table', 0, 0.6, 1.8, 1.0), item('chair', 'dining-chair', -0.7, 0.6, 0.45, 0.45, -Math.PI / 2)];
      // (Its hips under the top, it is no seat at all now: no meal seat either.)
      expect(seatsAt(backed).find((candidate) => candidate.itemId === 'chair')?.mealOnly).toBeUndefined();
    });

    it('never comes in through a partition', () => {
      // A desk chair against a partition along x = −0.35: its right side is
      // the far side of the wall, so it is entered from the left.
      const walls: InteriorWall[] = [{ id: 'w', x1: -0.35, z1: -3, x2: -0.35, z2: 3 }];
      const items = [item('desk', 'desk', 0.3, -0.8, 1.2, 0.6), item('chair', 'chair', 0, 0, 0.5, 0.5, Math.PI)];
      const chair = seatsAt(items, walls).find((found) => found.itemId === 'chair')!;
      expect(chair.approachX).toBeGreaterThan(0);
      // Boxed in by the wall, the desk and a cabinet: the front stays (blocked), and it is passed over.
      const boxed = [...items, item('cab', 'bookshelf', 0.8, 0, 0.6, 0.6), item('back', 'bookshelf', 0, 0.8, 1.2, 0.4)];
      const stuck = seatsAt(boxed, walls).find((found) => found.itemId === 'chair')!;
      expect([stuck.approachX, stuck.approachZ]).toEqual([frontOf(boxed, 'chair').approachX, frontOf(boxed, 'chair').approachZ]);
    });

    it('leaves a sofa, a free front, and no ground at all alone', () => {
      const desk = [item('chair', 'chair', 0, 0, 0.5, 0.5, Math.PI)];
      expect(seatsAt(desk)).toEqual(findNpcSeats(desk));
      const sofa = [item('desk', 'desk', 0, -0.9, 1.2, 0.6), seat({ type: 'sofa', width: 0.6, rotation: Math.PI })];
      // The desk in front leaves less room to stand in: that is all.
      const [withGround] = seatsAt(sofa);
      expect(withGround!.standRoom).toBeLessThan(SIT_FEET_FORWARD);
      const { standRoom: _room, ...rest } = withGround!;
      expect(rest).toEqual(findNpcSeats(sofa)[0]);
    });
  });
});

describe('a chair at a table, sat down on from the side (#1203)', () => {
  const item = (id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0): FurnitureItem =>
    seat({ id, type, name: id, width, depth, height: type.includes('chair') ? 0.9 : 0.75, position: { x, z }, rotation });
  const table = item('table', 'dining-table', 0, 0, 1.4, 0.8);
  const seatsOf = (items: FurnitureItem[]) => findNpcSeats(items, seatGround(buildNpcNav({ items, interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!));
  const chairAt = (x: number, type = 'dining-chair') => item('chair', type, x, 0.4 + 0.225 + 0.05, 0.45, 0.45, Math.PI);
  const found = (items: FurnitureItem[]) => seatsOf(items).find((one) => one.itemId === 'chair')!;

  it('by the end of the table: in from the right along it, out to the left past the end, each from free floor', () => {
    const chair = chairAt(-0.7);
    const one = found([table, chair]);
    // Facing -z: its right is +x.
    expect(one.tableIn!.x).toBeGreaterThan(one.x + 0.55);
    expect(one.tableOut!.x).toBeLessThan(one.x - 0.3);
    const nav = buildNpcNav({ items: [table, chair], interiorWalls: [], keepOut: [], roomWidth: 6, roomDepth: 6 })!;
    expect(isFreeAt(nav, one.tableIn!.x, one.tableIn!.z)).toBe(true);
    expect(isFreeAt(nav, one.tableOut!.x, one.tableOut!.z)).toBe(true);
  });

  it('in the middle of the long side: in from the side, up the regular way (the table is to its left)', () => {
    const one = found([table, chairAt(-0.2)]);
    expect(one.tableIn).toBeDefined();
    expect(one.tableOut).toBeUndefined();
  });

  it('not with a chair beside it on the right, nor too near the table, nor for an armchair or a chair at no table', () => {
    expect(found([table, chairAt(-0.2), item('next', 'dining-chair', 0.35, 0.675, 0.45, 0.45, Math.PI)]).tableIn).toBeUndefined();
    // Pushed right up: the hips' way in passes too near the top's edge.
    expect(found([table, item('chair', 'dining-chair', -0.2, 0.4 + 0.2, 0.45, 0.45, Math.PI)]).tableIn).toBeUndefined();
    expect(found([table, chairAt(-0.2, 'armchair')]).tableIn).toBeUndefined();
    expect(found([chairAt(-0.2)]).tableIn).toBeUndefined();
  });
});
