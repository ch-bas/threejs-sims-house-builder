import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutAction, type LayoutState } from '../hooks/layout-reducer';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { buildPasteItems, clearClipboard, copyToClipboard } from './clipboard';
import { FURNITURE_CATALOG } from './constants';
import { furnitureBuildKey } from './furniture-scene';
import { hasCollisions } from './geometry';
import { buildNpcNav, isFreeAt } from './npc-path';
import { householdLacks } from './npc-needs';
import { findNpcSeats, freeNpcSeats, type SeatGround } from './npc-seats';
import { SEAT_POSES, asDropped, droppedAmong, isSeatPose, personBand, personSeatPose, pruneSeats, remapSeats, seatPlaces, seatTakenByPlaced, seatUnder, settleSeats, standUp } from './person-seat';
import { planRoomTransfer } from './room-transfer';
import { parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl } from './share';
import type { CatalogItem, FurnitureItem, SeatPose } from './types';

function catalogue(type: string): CatalogItem {
  const entry = FURNITURE_CATALOG.find((item) => item.type === type);
  if (!entry) throw new Error(type);
  return entry;
}

/** A catalogue piece placed at (x, z), locked as placement leaves it. */
function piece(type: string, id: string, x: number, z: number, overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  const { width, depth, height, category, name } = catalogue(type);
  return makeItem({ id, type, name, width, depth, height, ...(category ? { category } : {}), position: { x, z }, rotation: 0, locked: true, ...overrides });
}

const person = (id: string, x: number, z: number, overrides: Partial<FurnitureItem> = {}) => piece('person', id, x, z, overrides);

const stateWith = (items: FurnitureItem[]): LayoutState => ({ layout: makeLayout({ floors: [makeFloor({ items })] }), activeFloorIndex: 0 });
const itemsOf = (state: LayoutState) => state.layout.floors[0]!.items;
const byId = (state: LayoutState, id: string) => itemsOf(state).find((item) => item.id === id)!;
const run = (state: LayoutState, ...actions: LayoutAction[]) => actions.reduce(layoutReducer, state);

/** A state with a person sat on the seat by a drop: placed from the catalogue over it. */
function seatedOn(seat: FurnitureItem, extra: FurnitureItem[] = [], at = seat.position!): LayoutState {
  return run(stateWith([seat, ...extra]), { type: 'addCatalogItem', catalogItem: catalogue('person'), id: 'p', position: at });
}

describe('seat places (#1216)', () => {
  it('are the walkers’ slots: one on a chair, one per 0.65 m on a sofa, two on a double bed, none on a corner sofa or a stool', () => {
    expect(seatPlaces(piece('chair', 'c', 0, 0))).toHaveLength(1);
    expect(seatPlaces(piece('sofa', 's', 0, 0, { width: 2 }))).toHaveLength(3);
    expect(seatPlaces(piece('bed', 'b', 0, 0, { width: 1.6 }))).toHaveLength(2);
    expect(seatPlaces(piece('sofa', 's', 0, 0, { sofaShape: 'L-shape' }))).toHaveLength(0);
    expect(seatPlaces(piece('bar-stool', 'st', 0, 0))).toHaveLength(0);
    for (const type of ['dining-chair', 'armchair', 'loveseat', 'bench', 'office-chair', 'garden-bench']) {
      expect(seatPlaces(piece(type, type, 0, 0)).length).toBeGreaterThan(0);
    }
  });

  it('lists its poses; anything else is none', () => {
    expect(SEAT_POSES).toEqual(['sitting', 'texting']);
    expect(isSeatPose('texting')).toBe(true);
    expect(isSeatPose('constructor')).toBe(false);
  });
});

describe('sitting down (#1216)', () => {
  it('a person placed over a free chair sits on it, at its place, facing out of it', () => {
    const chair = piece('chair', 'c', 1, 1, { rotation: Math.PI / 2 });
    const sat = byId(seatedOn(chair), 'p');
    const place = seatPlaces(chair)[0]!;
    expect(sat.sitsOn).toBe('c');
    expect(sat.seatPlace).toBeUndefined();
    expect(sat.position).toEqual({ x: place.x, z: place.z });
    expect(sat.rotation).toBeCloseTo(Math.PI / 2);
  });

  it('a person put down beside a seat stands; one over an outdoor bench or a bed sits', () => {
    expect(byId(seatedOn(piece('chair', 'c', 1, 1), [], { x: 2.5, z: 1 }), 'p').sitsOn).toBeUndefined();
    expect(byId(seatedOn(piece('bed', 'b', 0, 0, { width: 1.6 })), 'p').sitsOn).toBe('b');
  });

  it('a person dragged onto a sofa sits at the nearest place', () => {
    const sofa = piece('sofa', 's', 0, 0, { width: 2 });
    const places = seatPlaces(sofa);
    const state = stateWith([sofa, person('p', 3, 3, { locked: false })]);
    const next = layoutReducer(state, { type: 'bulkSetPositions', positions: new Map([['p', { x: places[2]!.x + 0.05, z: 0.1 }]]) });
    expect(byId(next, 'p')).toMatchObject({ sitsOn: 's', seatPlace: 2, position: { x: places[2]!.x, z: places[2]!.z } });
  });

  it('two never share a place: the second stands where it is put, or takes the sofa’s next place', () => {
    const chair = piece('chair', 'c', 1, 1);
    const twice = run(seatedOn(chair), { type: 'addCatalogItem', catalogItem: catalogue('person'), id: 'q', position: { x: 1, z: 1 } });
    expect(byId(twice, 'q').sitsOn).toBeUndefined();
    expect(byId(twice, 'q').position).toEqual({ x: 1, z: 1 });
    const sofa = piece('sofa', 's', 0, 0, { width: 2 });
    const first = seatPlaces(sofa)[1]!;
    const both = run(seatedOn(sofa, [], { x: first.x, z: first.z }), { type: 'addCatalogItem', catalogItem: catalogue('person'), id: 'q', position: { x: first.x, z: first.z } });
    expect(byId(both, 'p').seatPlace).toBe(1);
    expect(byId(both, 'q').sitsOn).toBe('s');
    expect(byId(both, 'q').seatPlace).not.toBe(1);
  });
});

describe('standing up, in the edit’s own step (#1216)', () => {
  const chair = () => piece('chair', 'c', 1, 1, { locked: false });

  it('a moved seat leaves its sitter standing where it was', () => {
    const before = seatedOn(chair());
    const hips = byId(before, 'p').position;
    const next = layoutReducer(before, { type: 'moveItem', id: 'c', x: 3, z: 3 });
    expect(byId(next, 'c').position).toEqual({ x: 3, z: 3 });
    expect(byId(next, 'p').sitsOn).toBeUndefined();
    expect(byId(next, 'p').position).toEqual(hips);
    expect(hasCollisions(byId(next, 'p'), itemsOf(next), 8, 8)).toBe(false);
  });

  it('a turned seat stands its sitter up clear of it, in front', () => {
    const before = seatedOn(chair());
    const next = layoutReducer(before, { type: 'rotateItem', id: 'c' });
    const up = byId(next, 'p');
    expect(up.sitsOn).toBeUndefined();
    expect(up.position!.z).toBeGreaterThan(byId(before, 'p').position!.z + 0.3);
    expect(hasCollisions(up, itemsOf(next), 8, 8)).toBe(false);
  });

  it('a resized seat, a deleted one, a sold one and a corner sofa stand it up', () => {
    const before = seatedOn(chair());
    expect(byId(layoutReducer(before, { type: 'resizeItem', id: 'c', dimension: 'height', value: 1.2 }), 'p').sitsOn).toBeUndefined();
    const removed = layoutReducer(before, { type: 'removeItem', id: 'c' });
    expect(byId(removed, 'p').sitsOn).toBeUndefined();
    expect(byId(removed, 'p').position).toEqual(byId(before, 'p').position);
    expect(byId(layoutReducer(before, { type: 'sellItems', ids: ['c'] }), 'p').sitsOn).toBeUndefined();
    const sofa = seatedOn(piece('sofa', 's', 0, 0, { locked: false }));
    expect(byId(sofa, 'p').sitsOn).toBe('s');
    expect(byId(layoutReducer(sofa, { type: 'setSofaShape', id: 's', shape: 'L-shape' }), 'p').sitsOn).toBeUndefined();
  });

  it('a recoloured seat keeps its sitter', () => {
    const before = seatedOn(chair());
    expect(byId(layoutReducer(before, { type: 'setColor', id: 'c', color: '#123456' }), 'p').sitsOn).toBe('c');
  });

  it('a locked seat refuses the move: the same state, still sitting', () => {
    const before = seatedOn(piece('chair', 'c', 1, 1));
    expect(layoutReducer(before, { type: 'moveItem', id: 'c', x: 3, z: 3 })).toBe(before);
  });

  it('a lock pins a sitter to its seat, not to the room: it stands when the seat moves', () => {
    const before = seatedOn(chair());
    expect(byId(before, 'p').locked).toBe(true);
    expect(byId(layoutReducer(before, { type: 'moveItem', id: 'c', x: 3, z: 3 }), 'p').sitsOn).toBeUndefined();
  });

  it('is one undo step: the seat and its sitter change in one state', () => {
    const before = seatedOn(chair());
    const next = layoutReducer(before, { type: 'moveItem', id: 'c', x: 3, z: 3 });
    // Undo restores the snapshot before the action: both back, sitting.
    expect(byId(before, 'p').sitsOn).toBe('c');
    expect(byId(next, 'p').sitsOn).toBeUndefined();
    expect(byId(next, 'c').position).toEqual({ x: 3, z: 3 });
  });

  it('a sitter nudged and snapped back to its place changes nothing: the same state', () => {
    const before = run(seatedOn(chair()), { type: 'setLocked', id: 'p', locked: false });
    const at = byId(before, 'p').position!;
    expect(layoutReducer(before, { type: 'moveItem', id: 'p', x: at.x + 0.05, z: at.z })).toBe(before);
  });

  it('a sitter moved off its seat stands where it is put; one turned stands up facing the new way', () => {
    const before = run(seatedOn(chair()), { type: 'setLocked', id: 'p', locked: false });
    const moved = layoutReducer(before, { type: 'moveItem', id: 'p', x: 3, z: 3 });
    expect(byId(moved, 'p')).toMatchObject({ position: { x: 3, z: 3 } });
    expect(byId(moved, 'p').sitsOn).toBeUndefined();
    const turned = layoutReducer(before, { type: 'rotateItem', id: 'p' });
    expect(byId(turned, 'p').sitsOn).toBeUndefined();
    expect(byId(turned, 'p').rotation).toBeCloseTo(Math.PI / 2);
    expect(hasCollisions(byId(turned, 'p'), itemsOf(turned), 8, 8)).toBe(false);
  });

  it('a chair and its sitter moved together keep it sitting', () => {
    const before = run(seatedOn(chair()), { type: 'setLocked', id: 'p', locked: false });
    const at = byId(before, 'p').position!;
    const next = layoutReducer(before, { type: 'bulkSetPositions', positions: new Map([['c', { x: 2, z: 1 }], ['p', { x: at.x + 1, z: at.z }]]) });
    expect(byId(next, 'p').sitsOn).toBe('c');
    expect(byId(next, 'p').position!.x).toBeCloseTo(at.x + 1);
  });

  it('a duplicated sitter is a standing copy beside it, or sits at a free place under it', () => {
    const onChair = layoutReducer(seatedOn(chair()), { type: 'duplicateItem', sourceId: 'p', newId: 'copy' });
    expect(byId(onChair, 'copy').sitsOn).toBeUndefined();
    expect(byId(onChair, 'p').sitsOn).toBe('c');
    // Deep enough that the copy, half a metre on, still lands over it.
    const sofa = piece('sofa', 's', 0, 0, { width: 2, depth: 1.4 });
    const first = seatPlaces(sofa)[0]!;
    const onSofa = layoutReducer(seatedOn(sofa, [], { x: first.x, z: first.z }), { type: 'duplicateItem', sourceId: 'p', newId: 'copy' });
    expect(byId(onSofa, 'copy').sitsOn).toBe('s');
    expect(byId(onSofa, 'copy').seatPlace).toBe(1);
  });
});

describe('pasting (#1216)', () => {
  it('a chair pasted with its sitter brings it sitting on the copy; a sitter pasted alone stands beside', () => {
    const before = seatedOn(piece('chair', 'c', 1, 1));
    const sat = byId(before, 'p');
    const shift = (item: FurnitureItem, id: string): FurnitureItem => {
      const { locked: _locked, ...rest } = item;
      return { ...rest, id, position: { x: item.position!.x + 0.5, z: item.position!.z + 0.5 } };
    };
    const both = layoutReducer(before, { type: 'addItems', items: [shift(byId(before, 'c'), 'c2'), shift(sat, 'p2')] });
    expect(byId(both, 'p2')).toMatchObject({ sitsOn: 'c2', position: { x: sat.position!.x + 0.5, z: sat.position!.z + 0.5 } });
    expect(byId(both, 'p').sitsOn).toBe('c');
    const alone = layoutReducer(before, { type: 'addItems', items: [shift(sat, 'p2')] });
    expect(byId(alone, 'p2').sitsOn).toBeUndefined();
  });
});

describe('standing up boxed in (#1216)', () => {
  it('with the near spots taken, stands on the nearest clear spot further out, never inside furniture', () => {
    const chair = piece('chair', 'c', 0, 0);
    const sat = byId(seatedOn(chair), 'p');
    // Cabinets in front, to both sides and behind: every near spot is taken.
    const walls = [
      piece('cabinet', 'f', 0, 0.75),
      piece('cabinet', 'b', 0, -0.75),
      piece('cabinet', 'l', -0.75, 0, { rotation: Math.PI / 2 }),
      piece('cabinet', 'r', 0.75, 0, { rotation: Math.PI / 2 }),
    ];
    const items = [chair, ...walls, sat];
    const up = standUp(sat, items, { width: 8, depth: 8 }, { seat: chair });
    expect(up.sitsOn).toBeUndefined();
    expect(Math.hypot(up.position!.x - sat.position!.x, up.position!.z - sat.position!.z)).toBeGreaterThan(0.7);
    expect(hasCollisions(up, items.map((item) => (item.id === 'p' ? up : item)), 8, 8)).toBe(false);
  });
});

describe('poses (#1216)', () => {
  it('a seated pose is set on a sitter (looks: a lock doesn’t refuse it), refused for one standing', () => {
    const before = seatedOn(piece('chair', 'c', 1, 1));
    const texting = layoutReducer(before, { type: 'setSeatPose', id: 'p', pose: 'texting' });
    expect(byId(texting, 'p').seatPose).toBe('texting');
    expect(layoutReducer(texting, { type: 'setSeatPose', id: 'p', pose: 'texting' })).toBe(texting);
    expect(byId(layoutReducer(texting, { type: 'setSeatPose', id: 'p', pose: 'sitting' }), 'p').seatPose).toBeUndefined();
    expect(layoutReducer(before, { type: 'setSeatPose', id: 'p', pose: 'dancing' as SeatPose })).toBe(before);
    const standing = stateWith([person('p', 3, 3)]);
    expect(layoutReducer(standing, { type: 'setSeatPose', id: 'p', pose: 'texting' })).toBe(standing);
  });

  it('a standing pose stands a sitter up, clear of the seat, in one step', () => {
    const before = run(seatedOn(piece('sofa', 's', 0, 0)), { type: 'setSeatPose', id: 'p', pose: 'texting' });
    const next = layoutReducer(before, { type: 'setPersonPose', id: 'p', pose: 'waving' });
    const up = byId(next, 'p');
    expect(up.personPose).toBe('waving');
    expect(up.sitsOn).toBeUndefined();
    expect(up.seatPose).toBeUndefined();
    expect(hasCollisions(up, itemsOf(next), 8, 8)).toBe(false);
  });
});

describe('what the builder is told (#1216)', () => {
  it('the seat’s height and sink, a top in front, and the pose; null standing', () => {
    const sofa = piece('sofa', 's', 0, 0);
    const sat = byId(seatedOn(sofa), 'p');
    expect(personSeatPose(sat, [sofa, sat])).toEqual({ seatHeight: sofa.height * 0.64, sink: 0.04, atTop: false, pose: 'sitting' });
    expect(personSeatPose(person('q', 3, 3), [sofa])).toBeNull();
    const chair = piece('chair', 'c', 1, 1);
    const desk = piece('desk', 'd', 1, 1.6, { rotation: Math.PI });
    const atDesk = byId(seatedOn(chair, [desk]), 'p');
    expect(personSeatPose({ ...atDesk, seatPose: 'texting' }, [chair, desk, atDesk])).toMatchObject({ atTop: true, pose: 'texting' });
  });

  it('the outline’s band: floor to head, seated on the seat’s top', () => {
    expect(personBand(1.75, null)).toEqual({ bottom: 0, top: 1.75 });
    const seated = personBand(1.75, { seatHeight: 0.45, sink: 0 });
    expect(seated.top).toBeGreaterThan(1.2);
    expect(seated.top).toBeLessThan(1.4);
    expect(personBand(1.75, { seatHeight: 0.52, sink: 0.07 }).top).toBeCloseTo(seated.top, 6);
  });

  it('is part of the build key', () => {
    const key = (seat?: Parameters<typeof furnitureBuildKey>[0]['seat']) =>
      furnitureBuildKey({ item: person('p', 0, 0), collision: false, storeyHeight: 2.7, ghosted: false, peopleModelStage: 2, ...(seat ? { seat } : {}) });
    const sitting = { seatHeight: 0.45, sink: 0, atTop: false, pose: 'sitting' as const };
    expect(key(sitting)).not.toBe(key());
    expect(key(sitting)).not.toBe(key({ ...sitting, seatHeight: 0.5 }));
    expect(key(sitting)).not.toBe(key({ ...sitting, sink: 0.07 }));
    expect(key(sitting)).not.toBe(key({ ...sitting, atTop: true }));
    expect(key(sitting)).not.toBe(key({ ...sitting, pose: 'texting' }));
  });
});

describe('collision (#1216)', () => {
  it('a sitter is no clash with its own seat, only that one', () => {
    const chair = piece('chair', 'c', 1, 1);
    const state = seatedOn(chair);
    const sat = byId(state, 'p');
    expect(hasCollisions(sat, itemsOf(state), 8, 8)).toBe(false);
    expect(hasCollisions(chair, itemsOf(state), 8, 8)).toBe(false);
    const { sitsOn: _on, ...standing } = sat;
    expect(hasCollisions(standing, [chair, standing], 8, 8)).toBe(true);
    const box = piece('cabinet', 'x', sat.position!.x, sat.position!.z);
    expect(hasCollisions(sat, [...itemsOf(state), box], 8, 8)).toBe(true);
  });

  it('a sitter at a tucked dining chair is no clash with the table in front, only for that sitter', () => {
    const table = piece('dining-table', 't', 0, 0.6);
    const chair = piece('dining-chair', 'c', -0.7, 0.6, { rotation: Math.PI / 2 });
    const state = seatedOn(chair, [table]);
    const sat = byId(state, 'p');
    expect(sat.sitsOn).toBe('c');
    expect(personSeatPose(sat, itemsOf(state))!.atTop).toBe(true);
    expect(hasCollisions(sat, itemsOf(state), 8, 8)).toBe(false);
    expect(hasCollisions(table, itemsOf(state), 8, 8)).toBe(false);
    // Held over the chair, the ghost is clear too.
    const held = person('h', -0.7, 0.6);
    expect(hasCollisions(asDropped(held, [table, chair, held]), [table, chair], 8, 8)).toBe(false);
    // Standing there, or on a seat whose top this isn't, it clashes.
    const { sitsOn: _on, ...standing } = sat;
    expect(hasCollisions(standing, [table, chair, standing], 8, 8)).toBe(true);
    expect(hasCollisions({ ...sat, sitsOn: 'gone' }, [table, chair], 8, 8)).toBe(true);
  });

  it('a drag tests the held person as the drop leaves it, both ways', () => {
    const chair = piece('chair', 'c', 1, 1);
    // Over a free seat: clear.
    const over = person('h', 1, 1);
    const free = droppedAmong(over, [chair, over]);
    expect(free.item.sitsOn).toBe('c');
    expect(hasCollisions(free.item, free.items, 8, 8)).toBe(false);
    // A sitter dragged just off its seat but still overlapping it: red.
    const sat = byId(seatedOn(chair), 'p');
    const off = { ...sat, position: { x: 1 + 0.45, z: 1 } };
    const stood = droppedAmong(off, [chair, off]);
    expect(stood.item.sitsOn).toBeUndefined();
    expect(hasCollisions(stood.item, stood.items, 8, 8)).toBe(true);
    // Anything else is tested as it is.
    const items = [chair];
    expect(droppedAmong(chair, items)).toEqual({ item: chair, items });
  });

  it('a person held over a free seat is tested as sitting on it', () => {
    const chair = piece('chair', 'c', 1, 1);
    const held = person('p', 1, 1);
    expect(asDropped(held, [chair, held]).sitsOn).toBe('c');
    expect(hasCollisions(asDropped(held, [chair, held]), [chair], 8, 8)).toBe(false);
    expect(asDropped(chair, [chair])).toBe(chair);
  });
});

describe('the walkers (#1216)', () => {
  it('a place a placed person sits at is taken for the live walkers', () => {
    const sofa = piece('sofa', 's', 0, 0, { width: 2 });
    const free = freeNpcSeats([sofa]);
    expect(free).toHaveLength(3);
    const at = seatPlaces(sofa)[1]!;
    const state = seatedOn(sofa, [], { x: at.x, z: at.z });
    const left = freeNpcSeats(itemsOf(state));
    expect(left.map((seat) => seat.key)).toEqual(['s:0', 's:2']);
    expect(left.every((seat) => seat.places === 2)).toBe(true);
  });

  it('a bed with a sitter on it sleeps one party fewer', () => {
    const single = piece('bed', 'b', 0, 0, { width: 1 });
    expect(freeNpcSeats(itemsOf(seatedOn(single)))).toHaveLength(0);
    const double = piece('bed', 'b', 0, 0, { width: 1.6 });
    const seats = freeNpcSeats(itemsOf(seatedOn(double)));
    expect(seats).toHaveLength(1);
    expect(seats[0]!.places).toBe(1);
  });

  it('a bed got into from the side loses the sleeping place on the sitter’s half', () => {
    const bed = piece('bed', 'b', 0, 0, { width: 1.6, depth: 2.1 });
    const box = piece('blanket-box', 'x', 0, 1.05 + 0.225);
    const ground = (items: FurnitureItem[]): SeatGround => {
      const nav = buildNpcNav({ items, interiorWalls: [], keepOut: [], roomWidth: 8, roomDepth: 8 })!;
      return { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders };
    };
    for (const index of [0, 1]) {
      const at = seatPlaces(bed)[index]!;
      const items = [bed, box, person('p', at.x, at.z, { sitsOn: 'b', seatPlace: index, rotation: at.rotation })];
      const sides = findNpcSeats(items, ground(items)).filter((seat) => seat.itemId === 'b');
      expect(sides.map((seat) => Math.sign(seat.x))).toEqual([-1, 1]);
      const left = freeNpcSeats(items, ground(items)).filter((seat) => seat.itemId === 'b');
      expect(left).toHaveLength(1);
      // The other half is still a bed for one.
      expect(Math.sign(left[0]!.x)).toBe(-Math.sign(at.x));
      expect(left[0]!.places).toBe(1);
    }
  });

  it('the walkthrough’s player doesn’t sit inside a placed sitter, nor on a bed with one', () => {
    const sofa = piece('sofa', 's', 0, 0, { width: 2 });
    const [left, middle] = seatPlaces(sofa);
    const items = itemsOf(seatedOn(sofa, [], { x: middle!.x, z: middle!.z }));
    expect(seatTakenByPlaced(items, sofa, middle!.x, middle!.z)).toBe(true);
    expect(seatTakenByPlaced(items, sofa, left!.x, left!.z)).toBe(false);
    expect(seatTakenByPlaced([sofa], sofa, middle!.x, middle!.z)).toBe(false);
    const bed = piece('bed', 'b', 0, 0, { width: 1.6 });
    expect(seatTakenByPlaced(itemsOf(seatedOn(bed)), bed, 0.6, -0.5)).toBe(true);
  });

  it('what a house offers still counts a seat a placed person sits on', () => {
    const bed = piece('bed', 'b', 0, 0, { width: 1 });
    const items = itemsOf(seatedOn(bed));
    expect(findNpcSeats(items)).toHaveLength(1);
    expect(householdLacks({ width: 8, height: 8, floors: [{ items }] })[0]!.lacks).not.toContain('energy');
    expect(householdLacks({ width: 8, height: 8, floors: [{ items: [bed] }] })[0]!.lacks).not.toContain('energy');
  });
});

describe('saves, share links and imports (#1216)', () => {
  it('keeps a real seat; drops one on a missing seat, a non-seat, a bad place, a taken place, or not on a person', () => {
    const chair = piece('chair', 'c', 1, 1);
    const sat = byId(seatedOn(chair), 'p');
    const layout = makeLayout({
      floors: [
        makeFloor({
          items: [
            chair,
            { ...sat, seatPose: 'texting' },
            person('gone', 3, 3, { sitsOn: 'nothing' }),
            person('table', 3, 2, { sitsOn: 'd' }),
            person('far', 2, 3, { sitsOn: 'c', seatPlace: 4 }),
            person('twice', 1, 2, { sitsOn: 'c' }),
            person('posed', 2, 2, { seatPose: 'texting' }),
            piece('desk', 'd', -2, -2, { sitsOn: 'c' }),
            person('odd', -3, 2, { sitsOn: 'c', seatPose: 'flying' as SeatPose }),
          ],
        }),
      ],
    });
    const items = parseStoredLayout(JSON.parse(JSON.stringify(layout)))!.floors[0]!.items;
    const seatOf = (id: string) => {
      const item = items.find((entry) => entry.id === id)!;
      return [item.sitsOn, item.seatPlace, item.seatPose, 'sitsOn' in item];
    };
    expect(seatOf('p')).toEqual(['c', undefined, 'texting', true]);
    for (const id of ['gone', 'table', 'far', 'twice', 'posed', 'd', 'odd']) expect(seatOf(id)).toEqual([undefined, undefined, undefined, false]);
    // Positions load as stored.
    expect(items.find((item) => item.id === 'p')!.position).toEqual(sat.position);
    // A seat field of the wrong kind drops the seat, never the item or the house.
    for (const bad of [{ sitsOn: 3 as never }, { sitsOn: '' }, { sitsOn: 'c', seatPlace: -1 }, { sitsOn: 'c', seatPlace: 1.5 }, { sitsOn: 'c', seatPlace: 99 }, { sitsOn: 'c', seatPose: 7 as never }]) {
      const loaded = parseStoredLayout(makeLayout({ floors: [makeFloor({ items: [chair, person('q', 3, 3, bad)] })] }));
      const q = loaded!.floors[0]!.items.find((item) => item.id === 'q')!;
      expect([q.sitsOn, q.seatPlace, q.seatPose]).toEqual([undefined, undefined, undefined]);
    }
  });

  it('survives a share link', async () => {
    const state = run(seatedOn(piece('sofa', 's', 0, 0, { width: 2 }), [], { x: 0, z: 0 }), { type: 'setSeatPose', id: 'p', pose: 'texting' });
    const { url } = await encodeShareUrl(state.layout, 'https://example.test/');
    const shared = (await decodeShareUrl(url.slice(url.indexOf('#'))))!.floors[0]!.items.find((item) => item.id === 'p')!;
    expect(shared).toMatchObject({ sitsOn: 's', seatPlace: 1, seatPose: 'texting' });
  });

  it('pruneSeats and settleSeats return their input when nothing changes', () => {
    const items = itemsOf(seatedOn(piece('chair', 'c', 1, 1)));
    expect(pruneSeats(items)).toBe(items);
    expect(settleSeats(items, items, { width: 8, depth: 8 })).toBe(items);
    const plain = [piece('chair', 'c', 1, 1)];
    expect(pruneSeats(plain)).toBe(plain);
    expect(settleSeats(undefined, plain, { width: 8, depth: 8 })).toBe(plain);
  });

  it('a storey copied whole seats its sitters on the copied seats', () => {
    const chair = piece('chair', 'c', 1, 1);
    const sat = byId(seatedOn(chair), 'p');
    const copies = [{ ...chair, id: 'c2' }, { ...sat, id: 'p2' }];
    const settled = settleSeats(undefined, copies, { width: 8, depth: 8 });
    expect(settled[1]!.sitsOn).toBe('c2');
    expect(seatUnder(sat, sat.position!, [chair], new Map([['c', new Set([0])]]))).toBeNull();
  });

  it('a room copied with its sofa brings the sitter sitting on the copy', () => {
    const sofa = piece('sofa', 's', 0, 0, { width: 1.6 });
    const sat = byId(seatedOn(sofa), 'p');
    const box = [
      { id: 'n', x1: -1, z1: -1, x2: 1, z2: -1 },
      { id: 'e', x1: 1, z1: -1, x2: 1, z2: 1 },
      { id: 's', x1: 1, z1: 1, x2: -1, z2: 1 },
      { id: 'w', x1: -1, z1: 1, x2: -1, z2: -1 },
    ];
    const layout = makeLayout({ width: 10, height: 8, floors: [makeFloor({ id: 'g', interiorWalls: box, items: [sofa, sat] })] });
    const result = planRoomTransfer(layout, 0, { kind: 'copy', at: { x: 0, z: 0 }, dx: 3, dz: 0, idTag: 't' });
    if (!result || 'refusal' in result) throw new Error(`refused: ${result && 'refusal' in result ? result.refusal : 'none'}`);
    const items = result.floor.items;
    const sofaCopy = items.find((item) => item.type === 'sofa' && item.id !== 's')!;
    const copy = items.find((item) => item.type === 'person' && item.id !== 'p')!;
    expect(copy.sitsOn).toBe(sofaCopy.id);
    expect(copy.position!.x).toBeCloseTo(sat.position!.x + 3, 3);
    expect(copy.position!.z).toBeCloseTo(sat.position!.z, 3);
    expect(byId({ layout: { ...layout, floors: [result.floor] }, activeFloorIndex: 0 }, 'p').sitsOn).toBe('s');
  });

  it('a paste of a seat and its sitter seats the pasted sitter on the pasted seat; alone it stands', () => {
    const chair = piece('chair', 'c', 1, 1);
    const sat = byId(seatedOn(chair), 'p');
    copyToClipboard([chair, sat]);
    const pasted = buildPasteItems({ roomWidth: 8, roomDepth: 8, idTag: 't' });
    clearClipboard();
    expect(pasted[1]!.sitsOn).toBe(pasted[0]!.id);
    expect(remapSeats([sat], [{ ...sat, id: 'q' }])[0]).not.toHaveProperty('sitsOn');
    const plain = [chair];
    expect(remapSeats(plain, plain)).toBe(plain);
  });
});
