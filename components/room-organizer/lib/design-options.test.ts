// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  DESIGN_OPTIONS_KEY,
  actAsTabForTests,
  claimOnLoad,
  commitOptionSwitch,
  deleteOption,
  duringSwitch,
  importOptionSets,
  isAttached,
  listOptions,
  makeOption,
  nextOptionLetter,
  optionLayout,
  parseBackupOptionSets,
  parseOptionSets,
  readOptionSets,
  readOptionSetsForBackup,
  subscribeOptions,
  type OptionLetter,
} from './design-options';
import { loadLayout } from './persistence';
import { snapshotBeforeReplace } from './restore-point';
import { setTourPhase } from './tour-session';
import { listSnapshots, recordSnapshot } from './version-history';
import type { RoomLayout } from './types';

const house = (overrides: Parameters<typeof makeLayout>[0] = {}) => makeLayout({ id: 'house-1', ...overrides });
const withItems = (...ids: string[]) => house({ floors: [makeFloor({ items: ids.map((id, i) => makeItem({ id, position: { x: i - 2, z: 0 } })) })] });
const itemIds = (layout: RoomLayout | null) => layout?.floors[0]?.items.map((item) => item.id) ?? null;
const activeOf = (id = 'house-1') => listOptions(id).find((option) => option.active)?.letter ?? null;

/** What the panel does to open an option: commit, then its own load's restore point. */
function openOption(current: RoomLayout, letter: OptionLetter): RoomLayout {
  const incoming = optionLayout(current, letter)!;
  const result = commitOptionSwitch(current, letter, incoming);
  if (!result.ok) throw new Error(result.reason);
  duringSwitch(() => snapshotBeforeReplace(current));
  return result.layout;
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  setTourPhase('none');
});

describe('makeOption (#1113)', () => {
  it('stores the open house as A and opens the fork as B', () => {
    const current = house({ name: 'Cottage' });
    expect(makeOption(current, { now: 10 })).toEqual({ ok: true, letter: 'B', previous: 'A' });
    expect(listOptions(current.id)).toEqual([
      { letter: 'A', savedAt: 10, active: false },
      { letter: 'B', savedAt: 10, active: true },
    ]);
    expect(optionLayout(current, 'A')?.id).toBe('house-1');
  });

  it('forks the open option into C, then refuses a fourth', () => {
    makeOption(house());
    const edited = withItems('sofa');
    expect(makeOption(edited)).toMatchObject({ ok: true, letter: 'C', previous: 'B' });
    expect(itemIds(optionLayout(edited, 'B'))).toEqual(['sofa']);
    expect(nextOptionLetter('house-1')).toBeNull();
    expect(makeOption(edited)).toEqual({ ok: false, reason: 'full' });
  });

  it('is never written during a tour', () => {
    setTourPhase('touring');
    expect(makeOption(house())).toEqual({ ok: false, reason: 'tour' });
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBeNull();
  });

  it('refuses a house with no id', () => {
    expect(makeOption(makeLayout())).toEqual({ ok: false, reason: 'no-id' });
  });

  it('signals listeners', () => {
    const listener = vi.fn();
    const stop = subscribeOptions(listener);
    makeOption(house());
    stop();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('lets restore points give way on a full quota', () => {
    const items = Array.from({ length: 800 }, (_, i) => makeItem({ id: `item-${i}` }));
    expect(recordSnapshot(makeLayout({ name: 'Old', floors: [makeFloor({ items })] }))).toBe(true);
    let used = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)!;
      used += key.length + (window.localStorage.getItem(key) ?? '').length;
    }
    const capacity = used + 50;
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      let total = key.length + value.length;
      for (let i = 0; i < this.length; i++) {
        const other = this.key(i);
        if (other !== null && other !== key) total += other.length + (this.getItem(other) ?? '').length;
      }
      if (total > capacity) throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      original.call(this, key, value);
    });
    expect(makeOption(house())).toMatchObject({ ok: true });
    expect(listSnapshots()).toHaveLength(0);
  });

  it('refuses without room and leaves storage as it was', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });
    expect(makeOption(house())).toEqual({ ok: false, reason: 'quota' });
    vi.restoreAllMocks();
    expect(readOptionSets()).toEqual([]);
  });
});

describe('commitOptionSwitch', () => {
  it('stores the open option, makes the incoming house the main save, attaches its letter', () => {
    makeOption(house({ name: 'A house' }));
    const b = house({ name: 'B house' });
    const opened = openOption(b, 'A');
    expect(opened.name).toBe('A house');
    expect(opened.id).toBe('house-1');
    expect(loadLayout()?.name).toBe('A house');
    expect(optionLayout(opened, 'B')?.name).toBe('B house');
    expect(activeOf()).toBe('A');
  });

  it('refuses the open option and a missing one', () => {
    const current = house();
    makeOption(current);
    expect(commitOptionSwitch(current, 'B', current)).toEqual({ ok: false, reason: 'missing' });
    expect(commitOptionSwitch(current, 'C', current)).toEqual({ ok: false, reason: 'missing' });
  });

  it('puts the options back when the main save is refused', () => {
    makeOption(house({ name: 'A house' }));
    const before = window.localStorage.getItem(DESIGN_OPTIONS_KEY);
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'standalone-room-organizer-layout') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      original.call(this, key, value);
    });
    const b = house({ name: 'B work' });
    expect(commitOptionSwitch(b, 'A', optionLayout(b, 'A')!)).toEqual({ ok: false, reason: 'quota' });
    vi.restoreAllMocks();
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(before);
    expect(activeOf()).toBe('B');
  });

  it('belongs to the house id family: another house sees no options', () => {
    makeOption(house());
    const other = makeLayout({ id: 'house-2' });
    expect(listOptions(other.id)).toEqual([]);
    expect(commitOptionSwitch(other, 'A', other)).toEqual({ ok: false, reason: 'missing' });
  });
});

describe('any other whole-house load lets go (review #1)', () => {
  it('make A/B, edit B, open A, open B, load an older same-id copy, switch: slot B keeps b-work', () => {
    makeOption(withItems('base')); // A and B, B open
    const bWork = withItems('base', 'b-work');
    const a = openOption(bWork, 'A');
    expect(itemIds(optionLayout(a, 'B'))).toEqual(['base', 'b-work']);
    const b = openOption(a, 'B');
    expect(itemIds(b)).toEqual(['base', 'b-work']);
    // A History restore or library copy of the same house, older.
    snapshotBeforeReplace(b);
    const older = withItems('old');
    expect(isAttached(older.id)).toBe(false);
    // The house on screen is none of the options now: opening A stores it nowhere.
    openOption(older, 'A');
    expect(itemIds(optionLayout(withItems(), 'B'))).toEqual(['base', 'b-work']);
    expect(activeOf()).toBe('A');
  });

  it('stores the outgoing attached option one last time before letting go', () => {
    makeOption(withItems('base'));
    snapshotBeforeReplace(withItems('base', 'late-edit'));
    expect(activeOf()).toBeNull();
    expect(itemIds(optionLayout(withItems(), 'B'))).toEqual(['base', 'late-edit']);
  });

  it('lets go of every house, not only the outgoing one', () => {
    makeOption(house());
    makeOption(makeLayout({ id: 'house-2' }));
    snapshotBeforeReplace(makeLayout({ id: 'house-3' }));
    expect(activeOf('house-1')).toBeNull();
    expect(activeOf('house-2')).toBeNull();
  });

  it('an unattached house is kept as an option of its own, and attached to it', () => {
    makeOption(house());
    snapshotBeforeReplace(house());
    const copy = withItems('copy');
    expect(nextOptionLetter(copy.id)).toBe('C');
    expect(makeOption(copy)).toEqual({ ok: true, letter: 'C', previous: null });
    expect(activeOf()).toBe('C');
    const slot = readOptionSets()[0]!.options.find((option) => option.letter === 'C');
    expect(itemIds(slot!.layout as RoomLayout)).toEqual(['copy']);
  });

  it('a backup of an unattached house carries the slots as stored', () => {
    makeOption(withItems('base'));
    snapshotBeforeReplace(withItems('base'));
    const [set] = readOptionSetsForBackup(withItems('other'));
    expect(set!.options.map((option) => itemIds(option.layout as RoomLayout))).toEqual([['base'], ['base']]);
  });
});

describe('two tabs (cross-tab review)', () => {
  it('tab 2 switches A→B, stale tab 1 then switches: slot B keeps tab 2’s work', () => {
    actAsTabForTests('one');
    makeOption(withItems('base')); // tab 1: A and B, B attached by tab 1
    // Tab 2 opens the saved house (B) and claims it, makes A then B its own.
    actAsTabForTests('two');
    claimOnLoad('house-1');
    expect(isAttached('house-1')).toBe(true);
    const twoA = openOption(withItems('base', 'two-b-work'), 'A');
    openOption(withItems(...itemIds(twoA)!, 'two-a-work'), 'B');
    const slots = () => readOptionSets()[0]!.options.map((option) => `${option.letter}:${itemIds(option.layout as RoomLayout)!.join('+')}`);
    expect(slots()).toEqual(['A:base+two-a-work', 'B:base+two-b-work']);
    // Tab 1 is stale: it shows no attached option.
    actAsTabForTests('one');
    expect(isAttached('house-1')).toBe(false);
    expect(listOptions('house-1').some((option) => option.active)).toBe(false);
    const stale = withItems('stale-tab-one');
    // Asked while it still thought it was attached: refused, nothing written.
    const before = window.localStorage.getItem(DESIGN_OPTIONS_KEY);
    expect(commitOptionSwitch(stale, 'A', optionLayout(stale, 'A')!, { expectAttached: true })).toEqual({ ok: false, reason: 'otherTab' });
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(before);
    // Opening one over its unattached house stores that house nowhere.
    openOption(stale, 'A');
    expect(slots()).toEqual(['A:base+two-a-work', 'B:base+two-b-work']);
  });

  it('a stale tab’s load, fork or backup never writes into the other tab’s slot', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    actAsTabForTests('two');
    claimOnLoad('house-1');
    actAsTabForTests('one');
    // A load in tab 1 leaves tab 2's attachment alone.
    snapshotBeforeReplace(withItems('stale'));
    actAsTabForTests('two');
    expect(isAttached('house-1')).toBe(true);
    actAsTabForTests('one');
    const [set] = readOptionSetsForBackup(withItems('stale'));
    expect(set!.options.map((option) => itemIds(option.layout as RoomLayout))).toEqual([['base'], ['base']]);
    // A fork from tab 1 keeps its house as a new letter and takes over.
    expect(makeOption(withItems('stale'))).toEqual({ ok: true, letter: 'C', previous: null });
    expect(itemIds(optionLayout(withItems(), 'B'))).toEqual(['base']);
    actAsTabForTests('two');
    expect(isAttached('house-1')).toBe(false);
  });
});

describe('deleteOption', () => {
  it('removes another option, never the open one, and drops a set left with only it', () => {
    const current = house();
    makeOption(current);
    expect(deleteOption(current, 'B')).toEqual({ ok: false, reason: 'missing' });
    expect(deleteOption(current, 'A')).toEqual({ ok: true });
    expect(listOptions(current.id)).toEqual([]);
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(JSON.stringify({ version: 1, sets: [] }));
  });
});

describe('stored entries (#348)', () => {
  it('reads what loads; an unattached letter it does not hold falls back to none', () => {
    expect(parseOptionSets('not json')).toEqual([]);
    const sets = parseOptionSets(
      JSON.stringify({ sets: [{ houseId: 'h', active: 'C', options: [{ letter: 'B', savedAt: 2, layout: house() }] }] })
    );
    expect(sets).toEqual([{ houseId: 'h', active: null, options: [{ letter: 'B', savedAt: 2, layout: house() }] }]);
  });

  it('keeps unreadable entries verbatim through a write, and never reuses their letter', () => {
    const brokenOption = { letter: 'A', savedAt: 1, layout: { nope: true } };
    const brokenSet = { houseId: 'x', options: 'junk' };
    window.localStorage.setItem(
      DESIGN_OPTIONS_KEY,
      JSON.stringify({ version: 1, sets: [{ houseId: 'house-1', active: null, options: [{ letter: 'B', layout: house() }, brokenOption] }, brokenSet] })
    );
    // No savedAt: no age.
    expect(listOptions('house-1')).toEqual([{ letter: 'B', savedAt: null, active: false }]);
    expect(makeOption(house())).toEqual({ ok: true, letter: 'C', previous: null });
    const stored = JSON.parse(window.localStorage.getItem(DESIGN_OPTIONS_KEY)!) as { sets: { options: unknown[] }[]; unreadable: unknown[] };
    expect(stored.sets[0]!.options).toContainEqual(brokenOption);
    expect(stored.unreadable).toEqual([brokenSet]);
  });
});

describe('backups', () => {
  it('carry the attached option as it is on screen', () => {
    makeOption(house({ name: 'First' }));
    const [set] = readOptionSetsForBackup(house({ name: 'Edited' }), undefined, 5);
    const open = set!.options.find((option) => option.letter === set!.active);
    expect((open!.layout as { name: string }).name).toBe('Edited');
  });

  it('restore add-only: missing letters join, a taken letter is reported, the same house is not', () => {
    const current = house({ name: 'Here' });
    makeOption(current); // A, B (open)
    const { sets, invalid } = parseBackupOptionSets([
      {
        houseId: 'house-1',
        active: 'A',
        options: [
          { letter: 'A', savedAt: 1, layout: house({ name: 'Here' }) },
          { letter: 'B', savedAt: 1, layout: house({ name: 'Another B' }) },
          { letter: 'C', savedAt: 1, layout: house({ name: 'From file' }) },
        ],
      },
      { nope: 1 },
    ]);
    expect(invalid).toBe(1);
    expect(importOptionSets(sets, current)).toEqual({ added: 1, alreadyHere: 1, letterTaken: 1, noRoom: 0, inTour: 0 });
    expect(listOptions(current.id).map((option) => `${option.letter}${option.active ? '*' : ''}`)).toEqual(['A', 'B*', 'C']);
  });

  it('a set new here joins unattached: the house on screen is none of its options', () => {
    const current = house({ name: 'Open' });
    const { sets } = parseBackupOptionSets([{ houseId: 'house-1', active: 'A', options: [{ letter: 'A', savedAt: 1, layout: house({ name: 'File A' }) }] }]);
    expect(importOptionSets(sets, current)).toMatchObject({ added: 1 });
    expect(isAttached(current.id)).toBe(false);
    expect(optionLayout(current, 'A')?.name).toBe('File A');
  });

  it('reports a tour and a refused write apart', () => {
    const { sets } = parseBackupOptionSets([{ houseId: 'h2', active: null, options: [{ letter: 'A', layout: house() }] }]);
    setTourPhase('touring');
    expect(importOptionSets(sets, house())).toMatchObject({ added: 0, inTour: 1, noRoom: 0 });
    setTourPhase('none');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    });
    expect(importOptionSets(sets, house())).toMatchObject({ added: 0, inTour: 0, noRoom: 1 });
  });
});
