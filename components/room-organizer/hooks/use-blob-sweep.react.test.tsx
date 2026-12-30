// @vitest-environment jsdom
// The clean-up as the page runs it (#1269): the hook, on the test fixtures'
// IndexedDB and Web Locks.
import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeIndexedDb, createFakeLocks, type FakeIndexedDb } from '../lib/__testfixtures__/fake-indexeddb';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { BLOB_SWEEP_KEY, SWEEP_GRACE_MS, resetTabLockForTests } from '../lib/blob-sweep';
import { clearClipboard, copyToClipboard } from '../lib/clipboard';
import { STORAGE_KEY } from '../lib/constants';
import { notifyWithUndo } from '../lib/editor-notices';
import { MODEL_RECORDS } from '../lib/model-store';
import { PLAN_IMAGE_RECORDS } from '../lib/plan-image-store';
import { RECOVERY_PAYLOADS } from '../lib/replace-recovery';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { useBlobSweep } from './use-blob-sweep';
import { useHistory } from './use-history';
import type { RoomLayout } from '../lib/types';

const ref = (digit: string): string => `sha256-${digit.repeat(64)}`;
const A = ref('a');
const B = ref('b');
const C = ref('c');
const START = 1_800_000_000_000;
const AFTER_START_MS = 30_000;

const house = (name: string, modelRef?: string): RoomLayout =>
  makeLayout({ id: 'house', name, floors: [makeFloor({ items: modelRef ? [makeItem({ id: 'model', modelRef })] : [] })] });
const models = (): string[] => idb.keys(MODEL_RECORDS.database, MODEL_RECORDS.objectStore);
const sweptAt = (): number => (JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY) ?? '{}') as { sweptAt?: number }).sweptAt ?? 0;
const unnamed = (): Record<string, number> =>
  (JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY) ?? '{}') as { unnamed?: Record<string, number> }).unnamed ?? {};

let idb: FakeIndexedDb;
let locks: ReturnType<typeof createFakeLocks>;

/** Two models, both marked long enough ago to go in this sweep. */
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  localStorage.clear();
  clearClipboard();
  resetTabLockForTests();
  idb = createFakeIndexedDb();
  locks = createFakeLocks();
  idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: A, bytes: new ArrayBuffer(8) }, { ref: B, bytes: new ArrayBuffer(8) }]);
  idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, []);
  idb.seed(RECOVERY_PAYLOADS.database, RECOVERY_PAYLOADS.objectStore, [], 'id');
  const since = START - SWEEP_GRACE_MS;
  localStorage.setItem(BLOB_SWEEP_KEY, JSON.stringify({ sweptAt: 0, unnamed: { [A]: since, [B]: since }, freed: { count: 0, bytes: 0 } }));
  vi.stubGlobal('indexedDB', idb.factory);
  vi.stubGlobal('navigator', { locks });
});

afterEach(() => {
  // Unmounted here: a history left mounted would still name its houses.
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetTourPhaseForTests();
  resetTabLockForTests();
  clearClipboard();
  localStorage.clear();
});

/** Lets the sweep that has started run to its end. */
async function settled(): Promise<void> {
  for (let turn = 0; turn < 40; turn += 1) await act(() => vi.advanceTimersByTimeAsync(1));
}

/** The timer fires and the sweep runs to its end. */
async function sweepRuns(): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(AFTER_START_MS));
  await settled();
  expect(sweptAt()).toBeGreaterThan(0);
}

/** A sweep that may not delete still writes the marks, without using up the day's run. */
async function heldBackSweepRuns(): Promise<void> {
  await act(() => vi.advanceTimersByTimeAsync(AFTER_START_MS));
  await settled();
  expect(sweptAt()).toBe(0);
}

describe('the clean-up hook (#1269)', () => {
  it('waits 30 s, then deletes the due records nothing names and keeps the one the house on screen names', async () => {
    renderHook(() => useBlobSweep(house('Home', A)));
    await act(() => vi.advanceTimersByTimeAsync(AFTER_START_MS - 100));
    await settled();
    expect(sweptAt()).toBe(0);
    expect(models()).toEqual([A, B]);
    await sweepRuns();
    expect(models()).toEqual([A]);
  });

  it('reads the house on screen when it is compared, not when the timer fired', async () => {
    const hook = renderHook((layout: RoomLayout) => useBlobSweep(layout), { initialProps: house('Home') });
    // The timer fires and the sweep starts on its first await...
    act(() => void vi.advanceTimersByTime(AFTER_START_MS));
    // ...and the house gains a model before anything is compared.
    hook.rerender(house('Home', B));
    await settled();
    expect(sweptAt()).toBeGreaterThan(0);
    expect(models()).toEqual([B]);
  });

  it('counts every undo and redo step', async () => {
    const hook = renderHook(
      (layout: RoomLayout) => {
        const history = useHistory(layout, () => undefined);
        useBlobSweep(layout);
        return history;
      },
      { initialProps: house('Home', A) }
    );
    // The model is deleted from the house: only an undo names it now.
    act(() => hook.result.current.commitNow());
    hook.rerender(house('Home'));
    expect(hook.result.current.canUndo).toBe(true);
    await sweepRuns();
    expect(models()).toEqual([A]);
  });

  it('counts the clipboard', async () => {
    copyToClipboard([makeItem({ id: 'copied', modelRef: B })]);
    renderHook(() => useBlobSweep(house('Home')));
    await sweepRuns();
    expect(models()).toEqual([B]);
  });

  it('counts a Replace restore’s safety copy', async () => {
    idb.seed(RECOVERY_PAYLOADS.database, RECOVERY_PAYLOADS.objectStore, [{ id: 'one', entries: [[STORAGE_KEY, JSON.stringify(house('Before', A))]] }], 'id');
    renderHook(() => useBlobSweep(house('Home')));
    await sweepRuns();
    expect(models()).toEqual([A]);
  });

  it('holds one tab lock under strict mode, so development can delete too', async () => {
    renderHook(() => useBlobSweep(house('Home')), { wrapper: StrictMode });
    expect(locks.requests).toBe(1);
    await sweepRuns();
    expect(models()).toEqual([]);
  });

  it('deletes nothing while another tab holds its lock, but still writes the marks', async () => {
    idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: C, bytes: new ArrayBuffer(8) }]);
    void locks.request('standalone-room-organizer-tab', { mode: 'shared' }, () => new Promise<never>(() => undefined));
    renderHook(() => useBlobSweep(house('Home')));
    await heldBackSweepRuns();
    expect(unnamed()[C]).toBe(START + AFTER_START_MS);
    expect(models()).toEqual([A, B, C]);
  });

  it('reads nothing in a tour, and nothing once unmounted', async () => {
    setTourPhase('touring');
    renderHook(() => useBlobSweep(house('Home')));
    await act(() => vi.advanceTimersByTimeAsync(AFTER_START_MS));
    await settled();
    resetTourPhaseForTests();
    const hook = renderHook(() => useBlobSweep(house('Home')));
    hook.unmount();
    await act(() => vi.advanceTimersByTimeAsync(AFTER_START_MS));
    await settled();
    expect(sweptAt()).toBe(0);
    expect(idb.transactions).toEqual([]);
    expect(models()).toEqual([A, B]);
  });

  // Last: the count of Undo notices is the page's, and stays for this file.
  it('deletes nothing in a page load that raised an Undo notice: what it would put back can’t be read', async () => {
    idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: C, bytes: new ArrayBuffer(8) }]);
    renderHook(() => useBlobSweep(house('Home')));
    // A saved house was deleted; its Undo holds the only copy.
    notifyWithUndo('Deleted “Cottage”', { current: () => null, undo: () => undefined });
    await heldBackSweepRuns();
    expect(unnamed()[C]).toBe(START + AFTER_START_MS);
    expect(models()).toEqual([A, B, C]);
  });
});
