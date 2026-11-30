// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autoAnswerConfirms } from './__testfixtures__/confirm';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { createBackup, parseBackup, type ParsedBackup } from './backup';
import { describeChanges, latestReplaceRecovery, offerBackupReplace, offerPutBack } from './backup-file';
import {
  COPY_IN_PROGRESS_MS,
  FIRST_COPY_AT,
  commitPlan,
  copiesToPrune,
  isReplaceScopeKey,
  offeredCopy,
  parseRecoveryMeta,
  parseRecoveryRecord,
  planPutBack,
  planReplace,
  recoveryRecordFor,
  type ReplacePlan,
  type ReplaceStore,
  valueDigest,
} from './backup-replace';
import { STORAGE_KEY } from './constants';
import { CUSTOM_SETS_STORAGE_KEY, listCustomSets, saveCustomSet } from './custom-sets';
import { subscribeNotices, type Notice } from './editor-notices';
import {
  LIBRARY_INDEX_KEY,
  LIBRARY_KEY_PREFIX,
  deleteUnlistedLayout,
  listSavedLayouts,
  loadNamedLayout,
  putBackUnlistedLayout,
  saveNamedLayout,
} from './library';
import { addReceivedLayout, listReceivedLayouts } from './pasteboard';
import { RECOVERY_STORAGE_KEY } from './persistence';
import { forgetPlanImagesForTests } from './plan-image-ref';
import {
  createMemoryPlanImageBackend,
  hashPlanImage,
  resetPlanImageStoreForTests,
  setPersistenceManagerForTests,
  setPlanImageBackendForTests,
} from './plan-image-store';
import { createMemoryRecoveryVault, setRecoveryVaultForTests, type RecoveryVault } from './replace-recovery';
import { MAX_STORAGE_ENTRY_CHARS, VERSION_HISTORY_STORAGE_KEY, keepSnapshot, listSnapshots, recordSnapshot } from './version-history';
import type { RoomLayout } from './types';

/**
 * #707: a Replace restore is a plan, a recovery copy, then a commit. These
 * tests hold it to: for any write the browser refuses, storage ends byte for
 * byte as it was; everything a finished plan touched comes back from its
 * recovery copy; a full store refuses whole and evicts no restore point.
 */

function house(name: string, items: number, id = `h-${name}`): RoomLayout {
  return makeLayout({
    id,
    name,
    floors: [makeFloor({ items: Array.from({ length: items }, (_, i) => makeItem({ id: `${name}-${i}`, position: { x: i % 5, z: Math.floor(i / 5) } })) })],
  });
}

const SIDEBAR = 'standalone-room-organizer-sidebar-tab';
const WELCOME = 'standalone-room-organizer-welcome-dismissed';

/**
 * localStorage as a plain map, with a quota in characters (keys + values,
 * like the browser's) and a switch that refuses the n-th write or delete.
 */
class TestStore implements ReplaceStore {
  data = new Map<string, string>();
  quota = Number.POSITIVE_INFINITY;
  /** Mutations so far (setItem and removeItem). */
  mutations = 0;
  /** Refuse mutations with these indexes; `refuseFrom` refuses every one from there on. */
  refuse = new Set<number>();
  refuseFrom = Number.POSITIVE_INFINITY;

  get length(): number {
    return this.data.size;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  private gate(): void {
    const n = this.mutations;
    this.mutations += 1;
    if (this.refuse.has(n) || n >= this.refuseFrom) {
      const error = new Error('refused');
      error.name = 'QuotaExceededError';
      throw error;
    }
  }
  used(): number {
    let total = 0;
    for (const [key, value] of this.data) total += key.length + value.length;
    return total;
  }
  setItem(key: string, value: string): void {
    this.gate();
    const previous = this.data.get(key);
    const next = this.used() - (previous === undefined ? 0 : key.length + previous.length) + key.length + value.length;
    if (next > this.quota) {
      const error = new Error('full');
      error.name = 'QuotaExceededError';
      throw error;
    }
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.gate();
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
  snapshot(): string {
    return JSON.stringify([...this.data.entries()].sort(([a], [b]) => (a < b ? -1 : 1)));
  }
  static copyOf(storage: Storage): TestStore {
    const store = new TestStore();
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key !== null) store.data.set(key, storage.getItem(key) ?? '');
    }
    return store;
  }
}

const OPEN = house('Open', 2, 'open-house');

/** This browser: a library with an unlisted blob and an unreadable index entry, restore points, a kept version… */
function seedLocal(): void {
  localStorage.clear();
  saveNamedLayout(house('A', 3, 'A-local'), 'A', { savedAt: 100 });
  saveNamedLayout(house('Only here', 5, 'only'), 'Only here', { savedAt: 102 });
  saveNamedLayout(house('Same', 6, 'same'), 'Same', { savedAt: 103 });
  addReceivedLayout(house('Received here', 2, 'r-here'));
  saveCustomSet([makeItem({ id: 'set-local' })], 'Local set');
  localStorage.setItem(SIDEBAR, '"local"');
  localStorage.setItem(STORAGE_KEY, JSON.stringify(OPEN));
  localStorage.setItem(`${RECOVERY_STORAGE_KEY}-1-abc`, '{"a recovery":"copy"}');
  recordSnapshot(house('Snap', 1, 'snap'), { force: true, now: () => 50 });
  recordSnapshot(house('Snap2', 2, 'snap2'), { force: true, now: () => 60 });
  const kept = listSnapshots()[0];
  if (kept) keepSnapshot(kept.id);
  // A blob no entry names, and an entry the library can't list.
  localStorage.setItem(`${LIBRARY_KEY_PREFIX}orphan`, JSON.stringify(house('Orphan', 1, 'orphan')));
  const index = JSON.parse(localStorage.getItem(LIBRARY_INDEX_KEY) ?? '{}') as { entries: unknown[] };
  index.entries.push({ id: 'broken', name: 7 });
  localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify(index));
  localStorage.setItem(`${LIBRARY_KEY_PREFIX}broken`, JSON.stringify(house('Broken', 1, 'broken')));
}

function parsed(o: object): ParsedBackup {
  const result = parseBackup(
    JSON.stringify({
      format: 'house-builder-backup',
      version: 1,
      exportedAt: 1,
      main: null,
      library: [],
      restorePoints: [],
      keptVersions: [],
      recoveryCopies: [],
      received: [],
      customSets: [],
      settings: {},
      ...o,
    })
  );
  if (!result.ok) throw new Error(result.reason);
  return result.bundle;
}

function incoming(): ParsedBackup {
  return parsed({
    main: house('Incoming open', 4, 'incoming-open'),
    library: [
      { name: 'A', savedAt: 200, layout: house('A', 9, 'A-backup') },
      { name: 'Same', savedAt: 103, layout: house('Same', 6, 'same') },
      { name: 'New', savedAt: 201, layout: house('New', 2, 'new') },
    ],
    received: [{ name: 'Received there', receivedAt: 5, layout: house('Received there', 1, 'r-there') }],
    customSets: [{ id: 'custom:x', name: 'Their set', savedAt: 7, items: [{ ...makeItem({ id: 'p1' }), position: { x: 0, y: 0, z: 0 } }] }],
    settings: { [WELCOME]: 'true' },
  });
}

/** The keys a Replace must never touch, with their values. */
function outsideScope(store: TestStore): string {
  return JSON.stringify([...store.data.entries()].filter(([key]) => !isReplaceScopeKey(key)).sort(([a], [b]) => (a < b ? -1 : 1)));
}

const identity = (layout: RoomLayout): RoomLayout => layout;

beforeEach(() => {
  seedLocal();
});

afterEach(() => {
  setRecoveryVaultForTests(undefined);
  localStorage.clear();
});

describe('planReplace (#707)', () => {
  it('counts every write and delete, the unlisted ones included', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    expect(plan.changes).toEqual({
      // New, and the backup's open house as "Incoming open (backup)".
      libraryAdded: 2,
      libraryReplaced: 1, // A
      libraryDeleted: 1, // Only here
      libraryUnlisted: 2, // the orphan blob, and the blob behind the unreadable entry
      received: { before: 1, after: 1 },
      customSets: { before: 1, after: 1 },
      settings: 2, // the sidebar tab goes, the welcome flag comes
    });
    // "Same" is the same house in the same slot: not written.
    expect(plan.ops.some((op) => op.key === `${LIBRARY_KEY_PREFIX}same`)).toBe(false);
    expect(plan.ops.every((op) => isReplaceScopeKey(op.key))).toBe(true);
    expect(describeChanges(plan.changes)).toContain('2 saved layouts that can’t be listed deleted');
  });

  it('plans nothing for a backup of this very browser', () => {
    // Without the broken parts a backup can't carry.
    localStorage.removeItem(`${LIBRARY_KEY_PREFIX}orphan`);
    localStorage.removeItem(`${LIBRARY_KEY_PREFIX}broken`);
    const index = JSON.parse(localStorage.getItem(LIBRARY_INDEX_KEY) ?? '{}') as { entries: { id: unknown }[] };
    index.entries = index.entries.filter((entry) => entry.id !== 'broken');
    localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify(index));
    const own = parseBackup(JSON.stringify(createBackup(OPEN)));
    if (!own.ok) throw new Error(own.reason);
    const plan = planReplace(own.bundle, OPEN, TestStore.copyOf(localStorage), { compact: identity });
    expect(plan.ops).toEqual([]);
  });

  it('applies deletes first, then shrinking writes, then growing ones', () => {
    const plan = planReplace(incoming(), OPEN, TestStore.copyOf(localStorage), { compact: identity, now: 300 });
    const rank = plan.ops.map((op) => (op.after === null ? 0 : op.before !== null && op.after.length <= op.before.length ? 1 : 2));
    expect(rank).toEqual([...rank].sort());
  });
});

describe('commitPlan (#707)', () => {
  it('makes the library, board, sets and settings match the backup and leaves everything else alone', () => {
    const store = TestStore.copyOf(localStorage);
    const outside = outsideScope(store);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    expect(commitPlan(plan, store)).toEqual({ ok: true });
    expect(outsideScope(store)).toBe(outside);
    // Read back through the real modules.
    localStorage.clear();
    for (const [key, value] of store.data) localStorage.setItem(key, value);
    expect(listSavedLayouts().map((entry) => entry.name).sort()).toEqual(['A', 'Incoming open (backup)', 'New', 'Same']);
    const a = listSavedLayouts().find((entry) => entry.name === 'A');
    expect(a && loadNamedLayout(a.id)?.floors[0]?.items.length).toBe(9);
    expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}orphan`)).toBeNull();
    expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}broken`)).toBeNull();
    expect(listReceivedLayouts().map((entry) => entry.name)).toEqual(['Received there']);
    expect(listCustomSets().map((set) => set.name)).toEqual(['Their set']);
    expect(localStorage.getItem(SIDEBAR)).toBeNull();
    expect(localStorage.getItem(WELCOME)).toBe('true');
  });

  it('leaves storage byte-identical for a refusal at every single write', () => {
    const base = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, base, { compact: identity, now: 300 });
    expect(plan.ops.length).toBeGreaterThan(5);
    for (let at = 0; at < plan.ops.length; at += 1) {
      const store = TestStore.copyOf(localStorage);
      const before = store.snapshot();
      store.refuse.add(at);
      const outcome = commitPlan(plan, store);
      expect(outcome, `refused at write ${at}`).toEqual({ ok: false, reason: 'quota', restored: true });
      expect(store.snapshot(), `refused at write ${at}`).toBe(before);
    }
  });

  it('puts everything a finished plan touched back from its recovery copy', () => {
    const store = TestStore.copyOf(localStorage);
    const before = store.snapshot();
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const record = recoveryRecordFor(plan, 'replace', 300);
    expect(commitPlan(plan, store)).toEqual({ ok: true });
    expect(store.snapshot()).not.toBe(before);
    const back = planPutBack(record, store);
    expect(commitPlan(back, store)).toEqual({ ok: true });
    expect(store.snapshot()).toBe(before);
  });

  it('keeps what was made after the Replace in the put-back’s own recovery copy', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const record = recoveryRecordFor(plan, 'replace', 300);
    commitPlan(plan, store);
    // A house saved after the Replace: a key the recovery copy doesn't know.
    store.setItem(`${LIBRARY_KEY_PREFIX}later`, JSON.stringify(house('Later', 1, 'later')));
    const afterEdit = store.snapshot();
    const back = planPutBack(record, store);
    expect(back.changes.libraryUnlisted).toBe(1);
    const second = recoveryRecordFor(back, 'put-back', 400);
    commitPlan(back, store);
    expect(store.getItem(`${LIBRARY_KEY_PREFIX}later`)).toBeNull();
    commitPlan(planPutBack(second, store), store);
    expect(store.snapshot()).toBe(afterEdit);
  });

  it('refuses a full store whole, and drops no restore point', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const growth = plan.ops.reduce((sum, op) => sum + (op.after?.length ?? 0) - (op.before?.length ?? 0), 0);
    expect(growth).toBeGreaterThan(0);
    store.quota = store.used() + Math.floor(growth / 2);
    const before = store.snapshot();
    const ring = store.getItem(VERSION_HISTORY_STORAGE_KEY);
    const outcome = commitPlan(plan, store);
    expect(outcome).toEqual({ ok: false, reason: 'quota', restored: true });
    expect(store.snapshot()).toBe(before);
    expect(store.getItem(VERSION_HISTORY_STORAGE_KEY)).toBe(ring);
  });

  it('refuses a plan that would leave the open house no room to autosave', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const before = store.snapshot();
    const outcome = commitPlan(plan, store, { current: OPEN, roomShortfall: () => 'autosave-room' });
    expect(outcome).toEqual({ ok: false, reason: 'autosave-room', restored: true });
    expect(store.snapshot()).toBe(before);
  });

  it('measures the autosave’s room with the library’s own rule, and puts everything back', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const growth = plan.ops.reduce((sum, op) => sum + (op.after?.length ?? 0) - (op.before?.length ?? 0), 0);
    // The plan fits; 64 KB for the autosave beside it doesn't.
    store.quota = store.used() + growth + 2_000;
    const before = store.snapshot();
    expect(commitPlan(plan, store, { current: OPEN })).toEqual({ ok: false, reason: 'autosave-room', restored: true });
    expect(store.snapshot()).toBe(before);
    store.quota = Number.POSITIVE_INFINITY;
    expect(commitPlan(plan, store, { current: OPEN })).toEqual({ ok: true });
  });

  it('refuses when storage changed after the plan, writing nothing', () => {
    const store = TestStore.copyOf(localStorage);
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    store.setItem(`${LIBRARY_KEY_PREFIX}meanwhile`, '{}');
    const before = store.snapshot();
    const mutations = store.mutations;
    expect(commitPlan(plan, store)).toEqual({ ok: false, reason: 'changed', restored: true });
    expect(store.snapshot()).toBe(before);
    expect(store.mutations).toBe(mutations);
  });

  it('says when it could not put everything back, and the recovery copy still can', () => {
    const store = TestStore.copyOf(localStorage);
    const before = store.snapshot();
    const plan = planReplace(incoming(), OPEN, store, { compact: identity, now: 300 });
    const record = recoveryRecordFor(plan, 'replace', 300);
    store.refuseFrom = 3; // the fourth write and every one after, the rollback's too
    const outcome = commitPlan(plan, store);
    expect(outcome).toEqual({ ok: false, reason: 'quota', restored: false });
    store.refuseFrom = Number.POSITIVE_INFINITY;
    expect(commitPlan(planPutBack(record, store), store)).toEqual({ ok: true });
    expect(store.snapshot()).toBe(before);
  });
});

/** A small seeded generator: the same cases on every run. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe('Replace, property: any refused write (#707)', () => {
  it('for random browsers, backups and failure points, nothing outside the plan changes and the plan is recoverable', () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const next = random(seed);
      const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
      const names = ['A', 'B', 'C', 'Café', 'Caf', 'D'];
      localStorage.clear();
      for (const name of names) if (next() < 0.5) saveNamedLayout(house(name, 1 + Math.floor(next() * 6), `${name}-l`), name, { savedAt: Math.floor(next() * 100) });
      if (next() < 0.5) addReceivedLayout(house('R', 1, `r-${seed}`));
      if (next() < 0.5) saveCustomSet([makeItem({ id: `s-${seed}` })], 'S');
      if (next() < 0.5) localStorage.setItem(SIDEBAR, '"x"');
      if (next() < 0.4) localStorage.setItem(`${LIBRARY_KEY_PREFIX}orphan`, '{"not":"a house"}');
      recordSnapshot(house('Snap', 1, `snap-${seed}`), { force: true, now: () => 10 });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(OPEN));
      const backup = parsed({
        main: next() < 0.5 ? house('Main', 3, 'main') : null,
        library: names.filter(() => next() < 0.5).map((name) => ({ name, savedAt: Math.floor(next() * 100), layout: house(name, 1 + Math.floor(next() * 6), `${name}-b`) })),
        received: next() < 0.5 ? [{ name: 'RB', receivedAt: 3, layout: house('RB', 1, 'rb') }] : [],
        customSets:
          next() < 0.5 ? [{ id: 'custom:b', name: 'B set', savedAt: 2, items: [{ ...makeItem({ id: 'q' }), position: { x: 0, y: 0, z: 0 } }] }] : [],
        settings: next() < 0.5 ? { [WELCOME]: 'true', [SIDEBAR]: pick(['"x"', '"y"']) } : {},
      });
      const base = TestStore.copyOf(localStorage);
      const plan: ReplacePlan = planReplace(backup, OPEN, base, { compact: identity, now: 500 });
      const outside = outsideScope(base);
      const original = base.snapshot();
      for (let at = 0; at <= plan.ops.length; at += 1) {
        const store = TestStore.copyOf(localStorage);
        if (at < plan.ops.length) store.refuse.add(at);
        const record = recoveryRecordFor(plan, 'replace', 500);
        const outcome = commitPlan(plan, store);
        expect(outsideScope(store), `seed ${seed}, write ${at}`).toBe(outside);
        if (at < plan.ops.length) {
          expect(outcome.ok, `seed ${seed}, write ${at}`).toBe(false);
          expect(store.snapshot(), `seed ${seed}, write ${at}`).toBe(original);
        } else {
          expect(outcome.ok, `seed ${seed}`).toBe(true);
          // The committed state is the plan's, key for key.
          for (const op of plan.ops) expect(store.getItem(op.key)).toBe(op.after);
          commitPlan(planPutBack(record, store), store);
          expect(store.snapshot(), `seed ${seed}, put back`).toBe(original);
        }
      }
    }
  });
});

describe('the recovery vault (#707)', () => {
  const plan = (): ReplacePlan => planReplace(incoming(), OPEN, TestStore.copyOf(localStorage), { compact: identity, now: 300 });
  /** Storage that holds every key as the plan found it: no copy's restore has run. */
  const untouchedStorage = (): TestStore => TestStore.copyOf(localStorage);
  /** A time this feature could have taken a copy at. */
  const T0 = FIRST_COPY_AT + 1_000_000;

  it('never offers a copy whose restore never ran, however the house is edited after, and prunes it (stale)', async () => {
    const store = untouchedStorage();
    const vault = createMemoryRecoveryVault();
    const leftover = recoveryRecordFor(plan(), 'replace', T0);
    await vault.put(leftover);
    // Ordinary use since: the sidebar tab is written, a new house is saved to the library.
    store.setItem(SIDEBAR, '"manage"');
    store.setItem(`${LIBRARY_KEY_PREFIX}newone`, JSON.stringify(house('Newone', 5, 'newone')));
    const index = JSON.parse(store.getItem(LIBRARY_INDEX_KEY) ?? '{}') as { entries: unknown[] };
    index.entries.push({ id: 'newone', name: 'Newone', savedAt: 9, itemCount: 5, floorCount: 1 });
    store.setItem(LIBRARY_INDEX_KEY, JSON.stringify(index));
    const metas = await vault.list();
    expect(offeredCopy(metas, store, T0)).toBeNull();
    // Possibly still in progress for a minute; then it goes.
    expect(copiesToPrune(metas, store, 3, null, T0 + 1_000)).toEqual([]);
    expect(copiesToPrune(metas, store, 3, null, T0 + COPY_IN_PROGRESS_MS + 1)).toEqual([leftover.id]);
  });

  it('never offers a copy that changes nothing, or one dated before this feature or a day ahead (crafted)', async () => {
    const store = untouchedStorage();
    const vault = createMemoryRecoveryVault();
    const replace = plan();
    const real = recoveryRecordFor(replace, 'replace', T0);
    await vault.put(real);
    await vault.markCommitted(real.id);
    const empty = { ...recoveryRecordFor(replace, 'replace', T0 + 5), changes: [], entries: [], untouched: [] };
    await vault.put(empty);
    await vault.markCommitted(empty.id);
    expect(offeredCopy(await vault.list(), store, T0 + 10)?.id).toBe(real.id);
    expect(copiesToPrune(await vault.list(), store, 3, null, T0 + 10)).toEqual([empty.id]);
    const ancient = recoveryRecordFor(replace, 'replace', 1);
    await vault.put(ancient);
    await vault.markCommitted(ancient.id);
    expect(offeredCopy(await vault.list(), store, T0 + 10)?.id).toBe(real.id);
    const future = recoveryRecordFor(replace, 'replace', T0 + 3 * 24 * 3600 * 1000);
    await vault.put(future);
    await vault.markCommitted(future.id);
    expect(offeredCopy(await vault.list(), store, T0 + 10)?.id).toBe(real.id);
  });

  it('lists copies in the order they were stored, whatever the clock or a value says', async () => {
    const vault = createMemoryRecoveryVault();
    // The clock goes back between copies: the newest copy has the oldest time.
    const records = [5_000, 9_000, 7_000, 1_000].map((at) => recoveryRecordFor(plan(), 'replace', at));
    for (const record of records) expect(await vault.put(record)).toBe(true);
    // A stored value naming its own place changes nothing.
    for (const [key, value] of vault.meta) vault.meta.set(key, { ...(value as object), seq: 1e9 - key });
    expect((await vault.list()).map((meta) => meta.takenAt)).toEqual([5_000, 9_000, 7_000, 1_000]);
  });

  it('decides on read whether a copy’s restore ran: a tab that died before the mark keeps its Undo', async () => {
    const store = untouchedStorage();
    const replace = plan();
    const record = recoveryRecordFor(replace, 'replace', T0);
    const vault = createMemoryRecoveryVault();
    await vault.put(record);
    // Before the commit: every key holds its value before, so nothing is offered.
    expect(offeredCopy(await vault.list(), store, T0)).toBeNull();
    expect(commitPlan(replace, store)).toEqual({ ok: true });
    // No mark was written (the tab died): storage shows the restore ran.
    const [meta] = await vault.list();
    expect(meta?.committed).toBe(false);
    expect(offeredCopy(await vault.list(), store, T0)?.id).toBe(record.id);
    // An ordinary edit since (the sidebar tab is written on every load) changes nothing.
    store.setItem(SIDEBAR, '"manage"');
    expect(offeredCopy(await vault.list(), store, T0)?.id).toBe(record.id);
    // And no prune removes it, however old it looks.
    expect(copiesToPrune(await vault.list(), store, 3, null, T0 + 10 * COPY_IN_PROGRESS_MS)).toEqual([]);
    // Its values still put everything back.
    const loaded = await vault.load(record.id);
    if (!loaded) throw new Error('unreadable');
    expect(commitPlan(planPutBack(loaded, store), store)).toEqual({ ok: true });
    expect(store.snapshot()).toBe(untouchedStorage().snapshot());
  });

  it('prunes only copies whose restore never ran, once they can’t be in progress, and all but the newest that ran', async () => {
    const store = untouchedStorage();
    const vault = createMemoryRecoveryVault();
    const neverRan = recoveryRecordFor(plan(), 'replace', 1_000);
    const inProgress = recoveryRecordFor(plan(), 'replace', 200_000);
    await vault.put(neverRan);
    await vault.put(inProgress);
    const ran: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const record = recoveryRecordFor(plan(), 'replace', 100 + i);
      await vault.put(record);
      await vault.markCommitted(record.id);
      ran.push(record.id);
    }
    const drop = copiesToPrune(await vault.list(), store, 3, ran[0] ?? null, 230_000);
    // The protected copy stays though it is the oldest that ran; the next oldest goes instead.
    expect(drop.sort()).toEqual([neverRan.id, ran[1]].sort());
  });

  it('refuses a copy whose values don’t match what it says it holds', async () => {
    const vault = createMemoryRecoveryVault();
    const record = recoveryRecordFor(plan(), 'replace', 10);
    await vault.put(record);
    const entries = vault.payloads.get(record.id) as [string, string | null][];
    const damaged = entries.map(([key, value]): [string, string | null] => [key, value === null ? null : `${value} `]);
    vault.payloads.set(record.id, damaged);
    expect(await vault.load(record.id)).toBeNull();
  });

  it('keeps no copy when the commit put everything back, and offers none', async () => {
    const memory = createMemoryRecoveryVault();
    setRecoveryVaultForTests(memory);
    // Every write refused: the commit fails and puts everything back.
    const text = JSON.stringify({ ...createBackup(OPEN), library: [] });
    const refuse = (): never => {
      const error = new Error('full');
      error.name = 'QuotaExceededError';
      throw error;
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    const answers = autoAnswerConfirms(true);
    try {
      expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(false);
    } finally {
      answers.stop();
      vi.restoreAllMocks();
    }
    expect(memory.meta.size).toBe(0);
    expect(memory.payloads.size).toBe(0);
    expect(await latestReplaceRecovery()).toBeNull();
  });
});

describe('parseRecoveryMeta (#707)', () => {
  const base = { id: '000000000000001-abc', takenAt: 1, kind: 'replace', committed: false, untouched: [] };
  const digests = (value: string | null): [string, string] => [valueDigest(value), valueDigest('after')];

  it('never lets a copy name a key outside the plan’s reach, twice, or under an id it never writes', () => {
    expect(parseRecoveryMeta({ ...base, changes: [[CUSTOM_SETS_STORAGE_KEY, ...digests(null)]] })).not.toBeNull();
    expect(parseRecoveryMeta({ ...base, changes: [[STORAGE_KEY, ...digests('x')]] })).toBeNull();
    expect(parseRecoveryMeta({ ...base, changes: [[VERSION_HISTORY_STORAGE_KEY, ...digests(null)]] })).toBeNull();
    expect(parseRecoveryMeta({ ...base, changes: [[SIDEBAR, ...digests(null)], [SIDEBAR, ...digests(null)]] })).toBeNull();
    expect(parseRecoveryMeta({ ...base, id: '~~~~ forever newest', changes: [] })).toBeNull();
    expect(parseRecoveryMeta({ ...base, takenAt: -5, changes: [] })).toBeNull();
    expect(parseRecoveryMeta({ ...base, committed: 'yes', changes: [] })).toBeNull();
  });

  it('takes any value this browser held, within the caps and matching its digest', () => {
    const blob = 'not json at all';
    const meta = parseRecoveryMeta({ ...base, changes: [[`${LIBRARY_KEY_PREFIX}a`, ...digests(blob)]] });
    if (!meta) throw new Error('meta');
    expect(parseRecoveryRecord(meta, [[`${LIBRARY_KEY_PREFIX}a`, blob]])).not.toBeNull();
    expect(parseRecoveryRecord(meta, [[`${LIBRARY_KEY_PREFIX}a`, 'something else']])).toBeNull();
    expect(parseRecoveryRecord(meta, [[`${LIBRARY_KEY_PREFIX}b`, blob]])).toBeNull();
    expect(parseRecoveryRecord(meta, [])).toBeNull();
    const huge = 'x'.repeat(MAX_STORAGE_ENTRY_CHARS + 1);
    const big = parseRecoveryMeta({ ...base, changes: [[`${LIBRARY_KEY_PREFIX}a`, ...digests(huge)]] });
    if (!big) throw new Error('meta');
    expect(parseRecoveryRecord(big, [[`${LIBRARY_KEY_PREFIX}a`, huge]])).toBeNull();
  });
});

describe('a saved-layout blob no entry lists (#707)', () => {
  it('can be deleted from Storage & backup, and put back; a listed one can’t be deleted this way', () => {
    const slot = listSavedLayouts()[0]?.id ?? '';
    expect(deleteUnlistedLayout(slot)).toBeNull();
    expect(deleteUnlistedLayout('orphan')).toBe(JSON.stringify(house('Orphan', 1, 'orphan')));
    expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}orphan`)).toBeNull();
    expect(putBackUnlistedLayout('orphan', '{"back":1}')).toBe(true);
    expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}orphan`)).toBe('{"back":1}');
    // Never over something written since.
    expect(putBackUnlistedLayout('orphan', 'x')).toBe(false);
    expect(deleteUnlistedLayout('_index')).toBeNull();
  });
});

describe('offerBackupReplace (#707)', () => {
  function vaultThat(put: boolean, mark = true): { vault: RecoveryVault; records: { readonly size: number } } {
    const inner = createMemoryRecoveryVault();
    const records = {
      get size() {
        return inner.meta.size;
      },
    };
    return {
      vault: {
        ...inner,
        put: (record) => (put ? inner.put(record) : Promise.resolve(false)),
        // The tab dies before the committed mark lands.
        markCommitted: (id) => (mark ? inner.markCommitted(id) : Promise.resolve(false)),
      },
      records,
    };
  }

  function storageText(): string {
    return JSON.stringify(Object.entries({ ...localStorage }).sort(([a], [b]) => (a < b ? -1 : 1)));
  }

  it('asks with the exact counts, as a danger question, then replaces and offers the way back', async () => {
    const { vault, records } = vaultThat(true);
    setRecoveryVaultForTests(vault);
    const before = storageText();
    const answers = autoAnswerConfirms(true);
    const text = JSON.stringify({ ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [{ name: 'New', savedAt: 9, layout: house('New', 2, 'new') }] });
    expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(true);
    answers.stop();
    expect(answers.asked[0]?.danger).toBe(true);
    expect(answers.asked[0]?.body).toContain('1 saved layout added');
    expect(answers.asked[0]?.body).toContain('3 saved layouts deleted');
    expect(listSavedLayouts().map((entry) => entry.name)).toEqual(['New']);
    expect(records.size).toBe(1);

    const again = autoAnswerConfirms(true);
    expect(await offerPutBack()).toBe(true);
    again.stop();
    expect(storageText()).toBe(before);
  });

  it('changes nothing when the recovery copy can’t be kept', async () => {
    setRecoveryVaultForTests(vaultThat(false).vault);
    const before = storageText();
    const answers = autoAnswerConfirms(true);
    expect(await offerBackupReplace(JSON.stringify({ ...createBackup(OPEN), library: [] }), 'b.json', () => OPEN)).toBe(false);
    answers.stop();
    expect(storageText()).toBe(before);
  });

  it('changes nothing without a recovery store, and asks nothing', async () => {
    setRecoveryVaultForTests(null);
    const before = storageText();
    const answers = autoAnswerConfirms(true);
    expect(await offerBackupReplace(JSON.stringify({ ...createBackup(OPEN), library: [] }), 'b.json', () => OPEN)).toBe(false);
    answers.stop();
    expect(answers.asked).toEqual([]);
    expect(storageText()).toBe(before);
  });

  it('changes nothing on Cancel', async () => {
    const { vault, records } = vaultThat(true);
    setRecoveryVaultForTests(vault);
    const before = storageText();
    const answers = autoAnswerConfirms(false);
    expect(await offerBackupReplace(JSON.stringify({ ...createBackup(OPEN), library: [] }), 'b.json', () => OPEN)).toBe(false);
    answers.stop();
    expect(storageText()).toBe(before);
    expect(records.size).toBe(0);
  });

  it('refuses, writing nothing, when another tab writes a version during the question', async () => {
    const { vault, records } = vaultThat(true);
    setRecoveryVaultForTests(vault);
    const slot = listSavedLayouts().find((entry) => entry.name === 'A')?.id ?? 'a';
    const otherTab = JSON.stringify(house('A', 11, 'A-other-tab'));
    const notices: Notice[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice));
    // Same counts before and after: only the content of a key the plan deletes differs.
    const answers = autoAnswerConfirms(() => {
      localStorage.setItem(`${LIBRARY_KEY_PREFIX}${slot}`, otherTab);
      return true;
    });
    const before = { ...localStorage };
    const text = JSON.stringify({ ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [] });
    expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(false);
    answers.stop();
    stop();
    expect({ ...localStorage }).toEqual({ ...before, [`${LIBRARY_KEY_PREFIX}${slot}`]: otherTab });
    expect(records.size).toBe(0);
    expect(notices.some((notice) => notice.message.includes('changed after the question'))).toBe(true);
  });

  it('keeps its Undo when the tab dies before the committed mark lands (death)', async () => {
    const { vault, records } = vaultThat(true, false);
    setRecoveryVaultForTests(vault);
    const before = storageText();
    const notices: Notice[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice));
    const answers = autoAnswerConfirms(true);
    const text = JSON.stringify({ ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [] });
    expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(true);
    stop();
    // The notice promised Undo, and Undo is there.
    expect(notices.some((notice) => notice.message.includes('Undo replace'))).toBe(true);
    expect(records.size).toBe(1);
    expect(await latestReplaceRecovery()).not.toBeNull();
    // The put-back prunes copies first; this one stays, and puts everything back.
    expect(await offerPutBack()).toBe(true);
    answers.stop();
    expect(storageText()).toBe(before);
  });

  it('replaces over a damaged blob no entry lists, and puts it back byte for byte (corrupt)', async () => {
    const { vault } = vaultThat(true);
    setRecoveryVaultForTests(vault);
    localStorage.setItem(`${LIBRARY_KEY_PREFIX}orphan`, '{"name":"Half');
    const before = storageText();
    const answers = autoAnswerConfirms(true);
    const text = JSON.stringify({ ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [] });
    expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(true);
    expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}orphan`)).toBeNull();
    expect(await offerPutBack()).toBe(true);
    answers.stop();
    expect(storageText()).toBe(before);
  });

  it('puts nothing back from a copy whose values were damaged, and says so', async () => {
    const inner = createMemoryRecoveryVault();
    setRecoveryVaultForTests(inner);
    const answers = autoAnswerConfirms(true);
    const text = JSON.stringify({ ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [] });
    expect(await offerBackupReplace(text, 'b.json', () => OPEN)).toBe(true);
    for (const [id, entries] of inner.payloads) {
      inner.payloads.set(id, (entries as [string, string | null][]).map(([key, value]): [string, string | null] => [key, value === null ? 'x' : `${value}x`]));
    }
    const after = storageText();
    const notices: Notice[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice));
    expect(await offerPutBack()).toBe(false);
    stop();
    answers.stop();
    expect(storageText()).toBe(after);
    expect(notices.some((notice) => notice.message.includes('can’t be read'))).toBe(true);
  });

  describe('a library house stored by its floor-plan image ref (#936)', () => {
    const IMAGE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    afterEach(() => {
      resetPlanImageStoreForTests();
      forgetPlanImagesForTests();
    });

    it('is the same house in the question and the commit: no false “overwritten”, no false “changed”', async () => {
      const ref = await hashPlanImage(IMAGE);
      if (!ref) throw new Error('no hash');
      // A fresh tab: the image is in the store, but this tab hasn't seen it.
      setPlanImageBackendForTests(createMemoryPlanImageBackend(new Map([[ref, IMAGE]])));
      setPersistenceManagerForTests({ persisted: () => Promise.resolve(true), persist: () => Promise.resolve(true) });
      const pictured = { ...house('Pic', 2, 'pic'), floorPlanImageRef: ref };
      localStorage.setItem(`${LIBRARY_KEY_PREFIX}pic`, JSON.stringify(pictured));
      const index = JSON.parse(localStorage.getItem(LIBRARY_INDEX_KEY) ?? '{}') as { entries: unknown[] };
      index.entries.push({ id: 'pic', name: 'Pic', savedAt: 5, itemCount: 2, floorCount: 1 });
      localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify(index));
      const { vault } = vaultThat(true);
      setRecoveryVaultForTests(vault);
      // The backup holds it inline, as every backup file does.
      const backup = { ...JSON.parse(JSON.stringify(createBackup(OPEN))), library: [{ name: 'Pic', savedAt: 5, layout: { ...house('Pic', 2, 'pic'), floorPlanImage: IMAGE } }] };
      const notices: Notice[] = [];
      const stop = subscribeNotices((notice) => notices.push(notice));
      const answers = autoAnswerConfirms(true);
      expect(await offerBackupReplace(JSON.stringify(backup), 'b.json', () => OPEN)).toBe(true);
      answers.stop();
      stop();
      expect(answers.asked[0]?.body).not.toContain('overwritten');
      expect(notices.some((notice) => notice.message.includes('changed after the question'))).toBe(false);
      expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}pic`)).toBe(JSON.stringify(pictured));
    });
  });

  describe('a backup with per-storey plans and planImages (#707 with #936)', () => {
    const GROUND = `data:image/jpeg;base64,${'G'.repeat(3000)}`;
    const UPPER = `data:image/jpeg;base64,${'U'.repeat(3000)}`;
    const POINT = `data:image/png;base64,${'P'.repeat(3000)}`;
    const LOCAL = `data:image/png;base64,${'L'.repeat(3000)}`;
    afterEach(() => {
      resetPlanImageStoreForTests();
      forgetPlanImagesForTests();
    });

    it('stores every image before the plan, so blobs name refs; Undo replace puts storage back byte for byte and the store keeps every image', async () => {
      const images = new Map<string, string>();
      setPlanImageBackendForTests(createMemoryPlanImageBackend(images));
      setPersistenceManagerForTests({ persisted: () => Promise.resolve(true), persist: () => Promise.resolve(true) });
      const [refGround, refUpper, refPoint, refLocal] = await Promise.all([GROUND, UPPER, POINT, LOCAL].map((image) => hashPlanImage(image)));
      if (!refGround || !refUpper || !refPoint || !refLocal) throw new Error('no hash');
      // This browser holds a saved layout that names its image by ref.
      images.set(refLocal, LOCAL);
      const local = { ...house('Local pic', 1, 'local-pic'), floorPlanImageRef: refLocal };
      localStorage.setItem(`${LIBRARY_KEY_PREFIX}local-pic`, JSON.stringify(local));
      const index = JSON.parse(localStorage.getItem(LIBRARY_INDEX_KEY) ?? '{}') as { entries: unknown[] };
      index.entries.push({ id: 'local-pic', name: 'Local pic', savedAt: 6, itemCount: 1, floorCount: 1 });
      localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify(index));
      const { vault } = vaultThat(true);
      setRecoveryVaultForTests(vault);
      const before = storageText();

      // The backup: a two-storey house with a plan on each storey, inline as
      // every backup file holds them, and an image only a restore point names.
      const twoStoreys = makeLayout({
        id: 'two',
        name: 'Two',
        floorPlanImage: GROUND,
        floors: [makeFloor(), makeFloor({ id: 'upper', name: 'Upper', floorPlanImage: UPPER })],
      });
      const backup = {
        ...JSON.parse(JSON.stringify(createBackup(OPEN))),
        library: [{ name: 'Two', savedAt: 9, layout: twoStoreys }],
        planImages: { [refPoint]: POINT },
      };
      const answers = autoAnswerConfirms(true);
      expect(await offerBackupReplace(JSON.stringify(backup), 'b.json', () => OPEN)).toBe(true);
      answers.stop();

      // Every image is in the store, and the plan saw them confirmed: the new
      // blob names both storeys' images by ref and holds neither inline.
      expect(images.get(refGround)).toBe(GROUND);
      expect(images.get(refUpper)).toBe(UPPER);
      expect(images.get(refPoint)).toBe(POINT);
      const slot = listSavedLayouts().find((entry) => entry.name === 'Two')?.id ?? '';
      const blob = localStorage.getItem(`${LIBRARY_KEY_PREFIX}${slot}`) ?? '';
      expect(blob).toContain(refGround);
      expect(blob).toContain(refUpper);
      expect(blob).not.toContain('GGGG');
      expect(blob).not.toContain('UUUU');
      // The Replace deleted the local saved layout.
      expect(localStorage.getItem(`${LIBRARY_KEY_PREFIX}local-pic`)).toBeNull();

      const undo = autoAnswerConfirms(true);
      expect(await offerPutBack()).toBe(true);
      undo.stop();
      // The safety copy covers localStorage only: the image store is
      // add-only (nothing ever deletes from it), so the put-back blob's ref
      // still resolves and the images the Replace added are harmless extras.
      expect(storageText()).toBe(before);
      expect(images.get(refLocal)).toBe(LOCAL);
      expect(images.size).toBe(4);
    });
  });
});
