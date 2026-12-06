// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  DESIGN_OPTIONS_KEY,
  DESIGN_OPTIONS_SAVED_KEY,
  actAsTabForTests,
  claimOnLoad,
  commitOptionSwitch,
  duringSwitch,
  isAttached,
  letGoOfOptions,
  listOptions,
  makeOption,
  noteOtherTabSave,
  optionLayout,
  optionOpenElsewhere,
  readOptionSets,
  readOptionSetsForBackup,
  type OptionLetter,
} from './design-options';
import { subscribeNotices } from './editor-notices';
import { loadLayout, saveLayout, saveOverStoredHouse } from './persistence';
import { snapshotBeforeReplace } from './restore-point';
import { setTourPhase } from './tour-session';
import type { RoomLayout } from './types';

/**
 * Design options across tabs and loads (#1113 review): only the tab whose
 * token the set carries stores into its slot, and only while the main save
 * is that tab's attached copy.
 */

const withItems = (...ids: string[]) =>
  makeLayout({ id: 'house-1', floors: [makeFloor({ items: ids.map((id, i) => makeItem({ id, position: { x: i - 2, z: 0 } })) })] });
const itemIds = (layout: unknown) => (layout as RoomLayout | null)?.floors[0]?.items.map((item) => item.id) ?? null;
const slots = () => readOptionSets()[0]!.options.map((option) => `${option.letter}:${itemIds(option.layout)!.join('+')}`);

/** What the panel does to open an option: commit, then its own load's restore point. */
function openOption(current: RoomLayout, letter: OptionLetter, opts: { takeOver?: boolean; expectAttached?: boolean } = {}): RoomLayout {
  const result = commitOptionSwitch(current, letter, optionLayout(current, letter)!, opts);
  if (!result.ok) throw new Error(result.reason);
  duringSwitch(() => snapshotBeforeReplace(current));
  return result.layout;
}

function tryOpen(current: RoomLayout, letter: OptionLetter, opts: { takeOver?: boolean; expectAttached?: boolean } = {}) {
  return commitOptionSwitch(current, letter, optionLayout(current, letter)!, opts);
}

afterEach(() => {
  actAsTabForTests('default');
  noteOtherTabSave(false);
  window.localStorage.clear();
  setTourPhase('none');
});

describe('two tabs', () => {
  it('tab 2 switches A→B, stale tab 1 then switches: slot B keeps tab 2’s work', () => {
    actAsTabForTests('one');
    makeOption(withItems('base')); // A and B, B attached by tab 1
    // Tab 2 opens the saved house (B, stamped as tab 1's copy) and claims it.
    actAsTabForTests('two');
    claimOnLoad('house-1');
    expect(isAttached('house-1')).toBe(true);
    const twoA = openOption(withItems('base', 'two-b-work'), 'A');
    openOption(withItems(...itemIds(twoA)!, 'two-a-work'), 'B');
    expect(slots()).toEqual(['A:base+two-a-work', 'B:base+two-b-work']);
    // Tab 1 is stale: no option shows as open there; B is open elsewhere.
    actAsTabForTests('one');
    expect(isAttached('house-1')).toBe(false);
    expect(listOptions('house-1').some((option) => option.active)).toBe(false);
    expect(optionOpenElsewhere('house-1')).toBe('B');
    const stale = withItems('stale-tab-one');
    const before = window.localStorage.getItem(DESIGN_OPTIONS_KEY);
    // Asked while it still showed itself attached: refused, nothing written.
    expect(tryOpen(stale, 'A', { expectAttached: true })).toEqual({ ok: false, reason: 'otherTab' });
    // Unasked, another tab's open option is never taken.
    expect(tryOpen(stale, 'A')).toEqual({ ok: false, reason: 'otherTab' });
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(before);
    // Taken over when asked: its own house is stored nowhere, tab 2 lets go.
    openOption(stale, 'A', { takeOver: true });
    expect(slots()).toEqual(['A:base+two-a-work', 'B:base+two-b-work']);
    actAsTabForTests('two');
    expect(isAttached('house-1')).toBe(false);
  });

  it('a stale tab’s backup carries the slots as stored; its Keep as option asks first', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    actAsTabForTests('two');
    claimOnLoad('house-1');
    actAsTabForTests('one');
    const [set] = readOptionSetsForBackup(withItems('stale'));
    expect((set!.options as { layout: unknown }[]).map((option) => itemIds(option.layout))).toEqual([['base'], ['base']]);
    expect(makeOption(withItems('stale'))).toEqual({ ok: false, reason: 'otherTab' });
    expect(makeOption(withItems('stale'), { takeOver: true })).toEqual({ ok: true, letter: 'C', previous: null });
    expect(itemIds(optionLayout(withItems(), 'B'))).toEqual(['base']);
    actAsTabForTests('two');
    expect(isAttached('house-1')).toBe(false);
  });

  it('unasked, an unattached tab opening an option leaves the live tab attached', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    actAsTabForTests('two');
    expect(tryOpen(withItems('two-house'), 'A')).toEqual({ ok: false, reason: 'otherTab' });
    actAsTabForTests('one');
    expect(isAttached('house-1')).toBe(true);
    // Asked and taken over: tab 1 lets go, and its house is still on its screen.
    actAsTabForTests('two');
    openOption(withItems('two-house'), 'A', { takeOver: true });
    actAsTabForTests('one');
    expect(isAttached('house-1')).toBe(false);
    expect(itemIds(loadLayout())).toEqual(['base']);
  });

  it('a newer tab claims on load, the older one autosaves its late edit: the newer tab’s switch is refused', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    saveLayout(withItems('base'));
    actAsTabForTests('two');
    claimOnLoad('house-1');
    const twoShows = loadLayout()!;
    actAsTabForTests('one');
    saveLayout(withItems('base', 'late-b-work')); // tab 1's autosave
    actAsTabForTests('two');
    expect(tryOpen(twoShows, 'A')).toEqual({ ok: false, reason: 'otherSave' });
    expect(makeOption(twoShows)).toEqual({ ok: false, reason: 'otherSave' });
    // Nothing stored over the late work, which is the main save.
    expect(slots()).toEqual(['A:base', 'B:base']);
    expect(itemIds(loadLayout())).toEqual(['base', 'late-b-work']);
  });

  it('while another tab’s save waits untaken, nothing attaches', () => {
    makeOption(withItems('base'));
    noteOtherTabSave(true);
    expect(tryOpen(withItems('base'), 'A')).toEqual({ ok: false, reason: 'otherSave' });
    expect(makeOption(withItems('base'))).toEqual({ ok: false, reason: 'otherSave' });
    noteOtherTabSave(false);
    expect(tryOpen(withItems('base'), 'A')).toMatchObject({ ok: true });
  });

  it('a reload claims the option its own main save is', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    saveLayout(withItems('base', 'edit'));
    expect(JSON.parse(window.localStorage.getItem(DESIGN_OPTIONS_SAVED_KEY)!)).toMatchObject({ houseId: 'house-1' });
    actAsTabForTests('reloaded');
    claimOnLoad('house-1');
    expect(isAttached('house-1')).toBe(true);
    openOption(withItems('base', 'edit'), 'A');
    expect(slots()).toEqual(['A:base', 'B:base+edit']);
  });
});

describe('loads from a tab without the token', () => {
  it('tour Keep a copy of a same-id share link: the set lets go; the next load claims nothing; slot B keeps its work', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    const a = openOption(withItems('base', 'b-work'), 'A');
    openOption(a, 'B');
    expect(slots()).toEqual(['A:base', 'B:base+b-work']);
    // Session 2: the player's own share link (same id), Keep a copy.
    actAsTabForTests('tour');
    setTourPhase('touring');
    const kept = saveOverStoredHouse(withItems('shared-snapshot'));
    expect(kept.ok).toBe(true);
    if (kept.ok) snapshotBeforeReplace(kept.previous);
    setTourPhase('kept');
    expect(readOptionSets()[0]!.active).toBeNull();
    expect(window.localStorage.getItem(DESIGN_OPTIONS_SAVED_KEY)).toBeNull();
    // Session 3: reload on the kept copy.
    actAsTabForTests('three');
    setTourPhase('none');
    expect(itemIds(loadLayout())).toEqual(['shared-snapshot']);
    claimOnLoad('house-1');
    expect(isAttached('house-1')).toBe(false);
    openOption(withItems('shared-snapshot'), 'A');
    expect(slots()).toEqual(['A:base', 'B:base+b-work']);
  });

  it('a main save another load wrote is never claimed, even with the set still attached', () => {
    actAsTabForTests('one');
    makeOption(withItems('base'));
    actAsTabForTests('other');
    saveLayout(withItems('someone-else'));
    actAsTabForTests('reloaded');
    claimOnLoad('house-1');
    expect(isAttached('house-1')).toBe(false);
  });

  it('a let-go whose last store is refused says where the work is, and still lets go', () => {
    makeOption(withItems('base'));
    const said: string[] = [];
    const stop = subscribeNotices((notice) => said.push(notice.message));
    const storage = window.localStorage;
    const full: Storage = {
      get length() {
        return storage.length;
      },
      clear: () => storage.clear(),
      key: (index) => storage.key(index),
      getItem: (key) => storage.getItem(key),
      removeItem: (key) => storage.removeItem(key),
      setItem: (key, value) => {
        if (key === DESIGN_OPTIONS_KEY && value.includes('late-work')) throw new DOMException('full', 'QuotaExceededError');
        storage.setItem(key, value);
      },
    };
    letGoOfOptions(withItems('base', 'late-work'), { storage: full });
    stop();
    expect(said.some((message) => /Option B couldn’t be stored/.test(message))).toBe(true);
    expect(readOptionSets()[0]!.active).toBeNull();
  });
});

describe('the store itself', () => {
  it('a newer build’s store is read-only here', () => {
    const text = JSON.stringify({ version: 2, sets: [{ houseId: 'house-1', active: null, options: [{ letter: 'A', savedAt: 1, layout: withItems('a') }, { letter: 'B', savedAt: 1, layout: withItems('b') }] }] });
    window.localStorage.setItem(DESIGN_OPTIONS_KEY, text);
    expect(listOptions('house-1').map((option) => option.letter)).toEqual(['A', 'B']);
    expect(makeOption(withItems('c'))).toEqual({ ok: false, reason: 'newer' });
    expect(window.localStorage.getItem(DESIGN_OPTIONS_KEY)).toBe(text);
  });

  it('fields this build doesn’t know survive a rewrite', () => {
    window.localStorage.setItem(
      DESIGN_OPTIONS_KEY,
      JSON.stringify({
        version: 1,
        future: 1,
        sets: [{ houseId: 'house-1', active: null, label: 'kept?', options: [{ letter: 'A', savedAt: 1, note: 'x', layout: withItems('a') }, { letter: 'B', savedAt: 1, layout: withItems('b') }] }],
      })
    );
    expect(makeOption(withItems('c'), { now: 5 })).toMatchObject({ ok: true, letter: 'C' });
    const stored = JSON.parse(window.localStorage.getItem(DESIGN_OPTIONS_KEY)!) as { future: number; sets: { label: string; options: { note?: string }[] }[] };
    expect(stored.future).toBe(1);
    expect(stored.sets[0]!.label).toBe('kept?');
    expect(stored.sets[0]!.options[0]!.note).toBe('x');
  });

  it('a backup carries unreadable option entries verbatim', () => {
    const odd = { letter: 'C', layout: 'not a house' };
    window.localStorage.setItem(
      DESIGN_OPTIONS_KEY,
      JSON.stringify({ version: 1, sets: [{ houseId: 'house-1', active: null, options: [{ letter: 'A', savedAt: 1, layout: withItems('a') }, odd] }] })
    );
    const [set] = readOptionSetsForBackup(null);
    expect(set!.options).toContainEqual(odd);
  });

  it('a refused main save whose rollback fails is attached again as it was', () => {
    makeOption(withItems('base'));
    const original = readOptionSets()[0]!;
    const storage = window.localStorage;
    let before: string | null = storage.getItem(DESIGN_OPTIONS_KEY);
    const flaky: Storage = {
      get length() {
        return storage.length;
      },
      clear: () => storage.clear(),
      key: (index) => storage.key(index),
      getItem: (key) => storage.getItem(key),
      removeItem: (key) => storage.removeItem(key),
      setItem: (key, value) => {
        if (key === 'standalone-room-organizer-layout') throw new DOMException('full', 'QuotaExceededError');
        // The byte-for-byte rollback fails once.
        if (key === DESIGN_OPTIONS_KEY && value === before) {
          before = null;
          throw new DOMException('full', 'QuotaExceededError');
        }
        storage.setItem(key, value);
      },
    };
    const current = withItems('base', 'b-work');
    const result = commitOptionSwitch(current, 'A', optionLayout(current, 'A')!, { storage: flaky });
    expect(result).toEqual({ ok: false, reason: 'quota' });
    const set = readOptionSets()[0]!;
    expect(set.active).toBe(original.active);
    expect(set.token).toBe(original.token);
    expect(isAttached('house-1')).toBe(true);
  });
});
