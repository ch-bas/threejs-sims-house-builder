// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  DESIGN_OPTIONS_KEY,
  deleteOption,
  importOptionSets,
  listOptions,
  makeOption,
  optionLayout,
  parseBackupOptionSets,
  parseOptionSets,
  readOptionSets,
  readOptionSetsForBackup,
  subscribeOptions,
  switchOption,
} from './design-options';
import { setTourPhase } from './tour-session';
import { listSnapshots, recordSnapshot } from './version-history';

const house = (overrides: Parameters<typeof makeLayout>[0] = {}) => makeLayout({ id: 'house-1', ...overrides });

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  setTourPhase('none');
});

describe('makeOption (#1113)', () => {
  it('stores the open house as A and opens the fork as B', () => {
    const current = house({ name: 'Cottage' });
    const result = makeOption(current, { now: 10 });
    expect(result).toEqual({ ok: true, letter: 'B', created: ['A', 'B'] });
    expect(listOptions(current.id)).toEqual([
      { letter: 'A', savedAt: 10, active: false },
      { letter: 'B', savedAt: 10, active: true },
    ]);
    // Both share the house id family.
    expect(optionLayout(current, 'A')?.id).toBe('house-1');
  });

  it('forks the open option into C, then refuses a fourth', () => {
    const current = house();
    makeOption(current);
    const edited = house({ floors: [makeFloor({ items: [makeItem({ id: 'sofa' })] })] });
    expect(makeOption(edited)).toMatchObject({ ok: true, letter: 'C', created: ['C'] });
    // B was stored with the edit it had when C was forked.
    expect(optionLayout(edited, 'B')?.floors[0]?.items.map((item) => item.id)).toEqual(['sofa']);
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

describe('switchOption', () => {
  it('stores the open option, then hands over the other', () => {
    const a = house({ name: 'A house' });
    makeOption(a); // A and B hold the same house; B is open
    const b = house({ name: 'B house' });
    const switched = switchOption(b, 'A');
    expect(switched.ok).toBe(true);
    if (!switched.ok) return;
    expect(switched.layout.name).toBe('A house');
    expect(switched.layout.id).toBe('house-1');
    // B's edits were kept, and A is now the open one.
    expect(optionLayout(switched.layout, 'B')?.name).toBe('B house');
    expect(listOptions(switched.layout.id).find((option) => option.active)?.letter).toBe('A');
  });

  it('refuses the open option and a missing one', () => {
    const current = house();
    makeOption(current);
    expect(switchOption(current, 'B')).toEqual({ ok: false, reason: 'missing' });
    expect(switchOption(current, 'C')).toEqual({ ok: false, reason: 'missing' });
  });

  it('belongs to the house id family: another house sees no options', () => {
    makeOption(house());
    const other = makeLayout({ id: 'house-2' });
    expect(listOptions(other.id)).toEqual([]);
    expect(switchOption(other, 'A')).toEqual({ ok: false, reason: 'missing' });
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

describe('parseOptionSets', () => {
  it('reads nothing from junk and leaves out options that do not load', () => {
    expect(parseOptionSets('not json')).toEqual([]);
    expect(parseOptionSets(JSON.stringify({ sets: 'x' }))).toEqual([]);
    const sets = parseOptionSets(
      JSON.stringify({
        sets: [
          {
            houseId: 'h',
            active: 'C',
            options: [
              { letter: 'B', savedAt: 2, layout: house() },
              { letter: 'A', savedAt: 1, layout: { nope: true } },
              { letter: 'D', savedAt: 1, layout: house() },
            ],
          },
        ],
      })
    );
    // The lost open option falls back to the first left.
    expect(sets).toEqual([{ houseId: 'h', active: 'B', options: [{ letter: 'B', savedAt: 2, layout: house() }] }]);
  });
});

describe('backups', () => {
  it('carry the open option as it is on screen', () => {
    const current = house({ name: 'First' });
    makeOption(current);
    const [set] = readOptionSetsForBackup(house({ name: 'Edited' }), undefined, 5);
    const open = set!.options.find((option) => option.letter === set!.active);
    expect((open!.layout as { name: string }).name).toBe('Edited');
  });

  it('restore add-only: missing letters join, the open option here stays open', () => {
    const current = house({ name: 'Here' });
    makeOption(current); // A, B (open)
    const { sets, invalid } = parseBackupOptionSets([
      { houseId: 'house-1', active: 'A', options: [{ letter: 'C', savedAt: 1, layout: house({ name: 'From file' }) }] },
      { nope: 1 },
    ]);
    expect(invalid).toBe(1);
    expect(importOptionSets(sets, current)).toEqual({ added: 1, skipped: 0 });
    expect(listOptions(current.id).map((option) => `${option.letter}${option.active ? '*' : ''}`)).toEqual(['A', 'B*', 'C']);
    // Again: nothing new.
    expect(importOptionSets(sets, current)).toEqual({ added: 0, skipped: 0 });
  });

  it('a set of the open house, new here, takes the open house as an option of its own', () => {
    const current = house({ name: 'Open' });
    const { sets } = parseBackupOptionSets([
      { houseId: 'house-1', active: 'A', options: [{ letter: 'A', savedAt: 1, layout: house({ name: 'File A' }) }] },
    ]);
    expect(importOptionSets(sets, current)).toEqual({ added: 1, skipped: 0 });
    expect(listOptions(current.id).find((option) => option.active)?.letter).toBe('B');
    expect(optionLayout(current, 'A')?.name).toBe('File A');
  });
});
