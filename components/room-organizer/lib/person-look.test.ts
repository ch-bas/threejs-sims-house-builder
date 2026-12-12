import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { hashSeed } from '../three/people-model';
import { makeCatalogItem, makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { buildPasteItems, clearClipboard, copyToClipboard } from './clipboard';
import { FURNITURE_CATALOG } from './constants';
import { furnitureBuildKey } from './furniture-scene';
import { PERSON_BODY_NAMES, PERSON_POSES, hashedPose, isPersonBodyName, isPersonPose, nextPersonBody, personBodyIndex, personBodyOf, personPoseOf, personSeed, withCopiedLook } from './person-look';
import { PERSON_BODIES } from './person-measures';
import { planRoomTransfer } from './room-transfer';
import { parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl } from './share';
import type { FurnitureItem, PersonBodyName, PersonPose } from './types';

const person = (overrides: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id: 'p1', type: 'person', name: 'Adult', width: 0.5, depth: 0.3, height: 1.75, category: 'people', ...overrides });

const stateWith = (items: FurnitureItem[]): LayoutState => ({ layout: makeLayout({ floors: [makeFloor({ items })] }), activeFloorIndex: 0 });

describe('person bodies (#1201)', () => {
  it('names the eight bodies in PERSON_BODIES order', () => {
    expect(PERSON_BODY_NAMES).toEqual(PERSON_BODIES.map((spec) => spec.name));
    PERSON_BODY_NAMES.forEach((name, index) => expect(personBodyIndex(name)).toBe(index));
    expect(isPersonBodyName('male3')).toBe(true);
    expect(isPersonBodyName('constructor')).toBe(false);
    expect(isPersonBodyName(3)).toBe(false);
  });

  it("hashes an id as the people model does, so an unchosen person keeps today's body", () => {
    for (const id of ['p1', 'person-1700000000000-abc', '', 'ü✓']) expect(personSeed(id)).toBe(hashSeed(id));
    for (let n = 0; n < 50; n++) {
      const id = `person-${n}`;
      expect(personBodyOf({ id })).toBe(PERSON_BODIES[hashSeed(id) % PERSON_BODIES.length]!.name);
    }
  });

  it('a chosen body wins over the hash; a bad one is ignored', () => {
    expect(personBodyOf({ id: 'p1', personBody: 'female4' })).toBe('female4');
    expect(personBodyOf({ id: 'p1', personBody: 'nobody' as PersonBodyName })).toBe(personBodyOf({ id: 'p1' }));
  });

  it('the next person is the first body nobody on the storey has, then the least used', () => {
    expect(nextPersonBody([])).toBe('female');
    expect(nextPersonBody([person({ personBody: 'female' }), makeItem({ type: 'chair' })])).toBe('male');
    const all = PERSON_BODY_NAMES.map((name, n) => person({ id: `p${n}`, personBody: name }));
    expect(nextPersonBody(all)).toBe('female');
    expect(nextPersonBody([...all, person({ id: 'x', personBody: 'female' })])).toBe('male');
    // An unchosen person counts with the body its id gives.
    const hashedFemale = Array.from({ length: 64 }, (_, n) => `p${n}`).find((id) => personBodyOf({ id }) === 'female')!;
    expect(nextPersonBody([person({ id: hashedFemale })])).toBe('male');
  });
});

describe('the saved body (#1201)', () => {
  it('keeps a body on a person, drops a bad one or one on anything else, never the item', () => {
    const layout = makeLayout({
      floors: [
        makeFloor({
          items: [
            person({ id: 'a', personBody: 'male2' }),
            person({ id: 'b', personBody: 'ghost' as PersonBodyName }),
            makeItem({ id: 'c', personBody: 'female' }),
          ],
        }),
      ],
    });
    const items = parseStoredLayout(JSON.parse(JSON.stringify(layout)))!.floors[0]!.items;
    expect(items.map((item) => [item.id, item.personBody])).toEqual([
      ['a', 'male2'],
      ['b', undefined],
      ['c', undefined],
    ]);
    expect(items.every((item) => item.personBody !== undefined || !('personBody' in item))).toBe(true);
    expect(parseStoredLayout(makeLayout({ floors: [makeFloor({ items: [person({ personBody: 7 as never })] })] }))).toBeNull();
  });

  it('a house without bodies loads unchanged', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [person()] })] });
    expect(parseStoredLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
  });

  it('survives a share link', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [person({ personBody: 'female3' })] })] });
    const { url } = await encodeShareUrl(layout, 'https://example.test/');
    const decoded = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(decoded!.floors[0]!.items[0]!.personBody).toBe('female3');
  });

  it('rebuilds the figure: the body is in the build key', () => {
    const key = (item: FurnitureItem) => furnitureBuildKey({ item, collision: false, storeyHeight: 2.7, ghosted: false, peopleModelStage: 2 });
    expect(key(person({ personBody: 'male' }))).not.toBe(key(person({ personBody: 'male2' })));
    expect(key(person())).not.toBe(key(person({ personBody: 'male' })));
  });
});

describe('setPersonBody (#1201)', () => {
  it('is one step, on a locked person too; a no-op or another type returns the same state', () => {
    const state = stateWith([person({ locked: true }), makeItem({ id: 'chair' })]);
    const next = layoutReducer(state, { type: 'setPersonBody', id: 'p1', body: 'male4' });
    expect(next.layout.floors[0]!.items[0]!.personBody).toBe('male4');
    expect(layoutReducer(next, { type: 'setPersonBody', id: 'p1', body: 'male4' })).toBe(next);
    expect(layoutReducer(state, { type: 'setPersonBody', id: 'chair', body: 'male4' })).toBe(state);
    expect(layoutReducer(state, { type: 'setPersonBody', id: 'p1', body: 'robot' as PersonBodyName })).toBe(state);
  });

  it('a placed person is the body the catalogue card showed, and never carries the catalogue variants', () => {
    const entry = FURNITURE_CATALOG.find((candidate) => candidate.type === 'person')!;
    let state = stateWith([person({ id: 'p0', personBody: 'female' })]);
    // A drag carries only the key: the storey's next body.
    state = layoutReducer(state, { type: 'addCatalogItem', catalogItem: entry, id: 'p1', position: { x: 1, z: 1 } });
    expect(state.layout.floors[0]!.items[1]!.personBody).toBe('male');
    // A tile's pick is placed as it is.
    state = layoutReducer(state, { type: 'addCatalogItem', catalogItem: { ...entry, personBody: 'male4' }, id: 'p2', position: { x: 2, z: 1 } });
    expect(state.layout.floors[0]!.items[2]!.personBody).toBe('male4');
    // Nothing else gets a body.
    state = layoutReducer(state, { type: 'addCatalogItem', catalogItem: makeCatalogItem(), id: 'c1', position: { x: 0, z: 2 } });
    expect('personBody' in state.layout.floors[0]!.items[3]!).toBe(false);
    expect(state.layout.floors[0]!.items.some((item) => 'variants' in item)).toBe(false);
  });
});

describe('person poses (#1202)', () => {
  it('lists the poses; anything else is no pose', () => {
    expect(PERSON_POSES).toEqual(['standing', 'looking', 'talking', 'listening', 'phone', 'waving']);
    expect(isPersonPose('waving')).toBe(true);
    expect(isPersonPose('seated')).toBe(false);
    expect(isPersonPose('toString')).toBe(false);
  });

  it("an unchosen person keeps the pose and the moment its id gave before the choice existed", () => {
    // The #1194 table, as it was in three/builders/builders-people.ts.
    const before = ['idle', 'idle', 'idle', 'idleLook', 'listen', 'talk', 'phoneText', 'idleLook'];
    const clipOf: Record<string, string> = { standing: 'idle', looking: 'idleLook', listening: 'listen', talking: 'talk', phone: 'phoneText' };
    for (let seed = 0; seed < 4000; seed += 7) {
      const mixed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) >>> 0;
      const mixedAgain = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39) >>> 0;
      const { pose, at } = hashedPose(seed);
      expect(clipOf[pose]).toBe(before[(mixed >>> 24) % before.length]);
      expect(at).toBe(((mixedAgain >>> 16) % 1000) / 1000);
    }
  });

  it('a chosen pose wins over the hash', () => {
    expect(personPoseOf({ id: 'p1', personPose: 'waving' })).toBe('waving');
    expect(personPoseOf({ id: 'p1' })).toBe(hashedPose(personSeed('p1')).pose);
    expect(personPoseOf({ id: 'p1', personPose: 'dancing' as PersonPose })).toBe(hashedPose(personSeed('p1')).pose);
  });

  it('keeps a pose on a person, drops a bad one or one on anything else, never the item', () => {
    const layout = makeLayout({
      floors: [
        makeFloor({
          items: [person({ id: 'a', personPose: 'phone' }), person({ id: 'b', personPose: 'seated' as PersonPose }), makeItem({ id: 'c', personPose: 'waving' })],
        }),
      ],
    });
    const items = parseStoredLayout(JSON.parse(JSON.stringify(layout)))!.floors[0]!.items;
    expect(items.map((item) => [item.id, item.personPose, 'personPose' in item])).toEqual([
      ['a', 'phone', true],
      ['b', undefined, false],
      ['c', undefined, false],
    ]);
    expect(parseStoredLayout(makeLayout({ floors: [makeFloor({ items: [person({ personPose: 1 as never })] })] }))).toBeNull();
  });

  it('survives a share link and rebuilds the figure', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [person({ personPose: 'talking' })] })] });
    const { url } = await encodeShareUrl(layout, 'https://example.test/');
    expect((await decodeShareUrl(url.slice(url.indexOf('#'))))!.floors[0]!.items[0]!.personPose).toBe('talking');
    const key = (item: FurnitureItem) => furnitureBuildKey({ item, collision: false, storeyHeight: 2.7, ghosted: false, peopleModelStage: 2 });
    expect(key(person({ personPose: 'talking' }))).not.toBe(key(person({ personPose: 'waving' })));
  });

  it('setPersonPose is one step, on a locked person too; a no-op or another type returns the same state', () => {
    const state = stateWith([person({ locked: true }), makeItem({ id: 'chair' })]);
    const next = layoutReducer(state, { type: 'setPersonPose', id: 'p1', pose: 'waving' });
    expect(next.layout.floors[0]!.items[0]!.personPose).toBe('waving');
    expect(layoutReducer(next, { type: 'setPersonPose', id: 'p1', pose: 'waving' })).toBe(next);
    expect(layoutReducer(state, { type: 'setPersonPose', id: 'chair', pose: 'waving' })).toBe(state);
    expect(layoutReducer(state, { type: 'setPersonPose', id: 'p1', pose: 'seated' as PersonPose })).toBe(state);
  });
});

describe('placing several people from one tile (#1201)', () => {
  it('a kept ghost (Shift) gives each person a body nobody on the storey has, wrapping after eight', () => {
    const entry = { ...FURNITURE_CATALOG.find((candidate) => candidate.type === 'person')!, personBody: 'male4' as const };
    let state = stateWith([]);
    for (let n = 0; n < 9; n++) state = layoutReducer(state, { type: 'addCatalogItem', catalogItem: entry, id: `p${n}`, position: { x: n * 0.5 - 2, z: 0 } });
    const bodies = state.layout.floors[0]!.items.map((item) => item.personBody);
    expect(bodies[0]).toBe('male4');
    expect(new Set(bodies.slice(0, 8)).size).toBe(8);
    expect(bodies[8]).toBe('female');
  });
});

describe('a copy of a person looks like its source (#1201)', () => {
  // An id whose hash body differs from the copy's id's, so the bug would show.
  const source = person({ id: 'p1', position: { x: 0, z: 0 } });
  const shown = personBodyOf(source);

  it('duplicate and storey duplicate write the shown body on the copy; the source stays without it', () => {
    let state = stateWith([source]);
    state = layoutReducer(state, { type: 'duplicateItem', sourceId: 'p1', newId: 'p1-copy' });
    const [original, copy] = state.layout.floors[0]!.items;
    expect('personBody' in original!).toBe(false);
    expect(copy!.personBody).toBe(shown);
    state = layoutReducer(stateWith([source]), { type: 'duplicateFloor', sourceIndex: 0, newId: 'f2', idSuffix: 'x' });
    expect(state.layout.floors[1]!.items.find((item) => item.type === 'person')!.personBody).toBe(shown);
  });

  it('paste and a room copy do too', () => {
    copyToClipboard([source]);
    expect(buildPasteItems({ roomWidth: 6, roomDepth: 6, idTag: 't' })[0]!.personBody).toBe(shown);
    clearClipboard();
    // A 2 × 2 box room in the middle of a 10 × 8 house, copied 3 m east.
    const box = [
      { id: 'n', x1: -1, z1: -1, x2: 1, z2: -1 },
      { id: 'e', x1: 1, z1: -1, x2: 1, z2: 1 },
      { id: 's', x1: 1, z1: 1, x2: -1, z2: 1 },
      { id: 'w', x1: -1, z1: 1, x2: -1, z2: -1 },
    ];
    const layout = makeLayout({ width: 10, height: 8, floors: [makeFloor({ id: 'g', interiorWalls: box, items: [source] })] });
    const result = planRoomTransfer(layout, 0, { kind: 'copy', at: { x: 0, z: 0 }, dx: 3, dz: 0, idTag: 't' });
    if (!result || 'refusal' in result) throw new Error('refused');
    const copy = result.floor.items.find((item) => item.id !== 'p1')!;
    expect(copy.personBody).toBe(shown);
    expect('personBody' in result.floor.items.find((item) => item.id === 'p1')!).toBe(false);
  });

  it('a chosen body is copied as it is', () => {
    expect(withCopiedLook(person({ personBody: 'male3' })).personBody).toBe('male3');
    const chair = makeItem();
    expect(withCopiedLook(chair)).toBe(chair);
  });
});

describe('a copy of a person stands as its source (#1202)', () => {
  it('writes the shown pose on a copy of an unchosen person, a chosen one as it is', () => {
    const source = person({ id: 'p1', position: { x: 0, z: 0 } });
    const state = layoutReducer(stateWith([source]), { type: 'duplicateItem', sourceId: 'p1', newId: 'p1-copy' });
    const [original, copy] = state.layout.floors[0]!.items;
    expect('personPose' in original!).toBe(false);
    expect(copy!.personPose).toBe(personPoseOf(source));
    expect(withCopiedLook(person({ personBody: 'male', personPose: 'waving' })).personPose).toBe('waving');
    // A copied person whose body was chosen still gets its pose written.
    expect(withCopiedLook(person({ personBody: 'male' })).personPose).toBe(personPoseOf(person()));
  });
});
