// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { createBackup, inlineBackupPlanImages, parseBackup, restoreBackup, storeBackupPlanImages, type ParsedBackup } from '../backup';
import { commitPlan, planReplace } from '../backup-replace';
import { STORAGE_KEY } from '../constants';
import { listSavedLayouts } from '../library';
import { createMemoryPlanImageBackend, resetPlanImageStoreForTests, setPersistenceManagerForTests, setPlanImageBackendForTests, storePlanImage } from '../plan-image-store';
import { keepLayout, listKeptVersions } from '../version-history';
import { APP_MODE_KEY, resetAppModeForTests } from './app-mode';
import { CAREER_STORAGE_KEY, EMPTY_CAREER, loadCareer, resetCareerStoreForTests, saveCareer } from './career-store';
import { MAIN_MODE_KEY, resetModeGuardForTests, setShownMode } from './mode-guard';
import { parkedHouseKey, parkHouse, readParkedHouse, reconcileModeSave } from './mode-houses';
import type { CareerState, CommissionRef, FinishedCommission } from './types';
import type { RoomLayout } from '../types';

/**
 * The career (#1025), the modes' houses (#1036), the images restore points
 * and kept versions name (#936) and the kept versions (#931) in one backup:
 * a backup carries them all, the add-only restore adds without replacing,
 * and a Replace restore (#707) leaves the career and the modes' houses alone.
 */

const KEPT_IMAGE = `data:image/png;base64,${'K'.repeat(4000)}`;
const PERSISTENT = { persisted: () => Promise.resolve(true) };

function house(name: string, items: number, extra: Partial<RoomLayout> = {}): RoomLayout {
  return makeLayout({
    id: `house-${name}`,
    name,
    floors: [makeFloor({ items: Array.from({ length: items }, (_, i) => makeItem({ id: `${name}-${i}`, position: { x: i, z: 0 } })) })],
    ...extra,
  });
}

function ref(startedAt: number): CommissionRef {
  return { id: `c-7-${startedAt}`, seed: 7, level: 1, startedAt };
}

function finished(startedAt: number, paid: number): FinishedCommission {
  return { ref: ref(startedAt), stars: 3, score: 90, paid, reputationDelta: 20, libraryId: `lib-${startedAt}`, finishedAt: startedAt + 1 };
}

const THEIR_CAREER: CareerState = { ...EMPTY_CAREER, money: 6_000, reputation: 40, history: [finished(1_000, 4_000), finished(3_000, 2_000)] };

function reread(text: string): ParsedBackup {
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.bundle;
}

function reset(): void {
  window.localStorage.clear();
  resetCareerStoreForTests();
  resetAppModeForTests();
  resetModeGuardForTests();
  resetPlanImageStoreForTests();
  setPlanImageBackendForTests(createMemoryPlanImageBackend(new Map()));
  setPersistenceManagerForTests(PERSISTENT);
}

/** A browser in game mode with a career, the home house parked, and a kept version naming its image by ref. */
async function backupFromHere(): Promise<string> {
  await storePlanImage(KEPT_IMAGE);
  const open = house('Job', 3);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(open));
  window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
  window.localStorage.setItem(MAIN_MODE_KEY, 'game');
  setShownMode('game');
  parkHouse('home', house('Home', 2));
  expect(saveCareer(THEIR_CAREER)).toBe(true);
  expect(keepLayout(house('Kept', 1, { floorPlanImage: KEPT_IMAGE }), { now: () => 2_000 }).ok).toBe(true);
  return JSON.stringify(await inlineBackupPlanImages(createBackup(open)));
}

describe('a backup with the career, the modes’ houses, images and kept versions', () => {
  beforeEach(reset);
  afterEach(() => {
    resetPlanImageStoreForTests();
    window.localStorage.clear();
  });

  it('carries all four, and reads them back', async () => {
    const bundle = reread(await backupFromHere());
    expect(bundle.career?.history).toHaveLength(2);
    expect(bundle.modeHouses.map((entry) => [entry.mode, entry.layout.name])).toEqual([['home', 'Home']]);
    expect(bundle.mainMode).toBe('game');
    expect(bundle.keptVersions).toHaveLength(1);
    expect(Object.values(bundle.planImages)).toEqual([KEPT_IMAGE]);
    // The kept version itself names its image by ref only.
    expect(JSON.stringify(bundle.keptVersions)).not.toContain('data:image');
  });

  it('restores add-only: the career merges, a parked house is never written over, a second restore adds nothing', async () => {
    const text = await backupFromHere();
    reset();
    // This browser: its own career with one of the file's houses, its own home house parked.
    const ours: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished(1_000, 4_000)] };
    expect(saveCareer(ours)).toBe(true);
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
    setShownMode('game');
    parkHouse('home', house('Our home', 4));
    const current = house('Our job', 1);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));

    const bundle = reread(text);
    await storeBackupPlanImages(bundle);
    const report = restoreBackup(bundle, current);
    expect(report.career).toBe(1);
    expect(loadCareer().history.map((entry) => entry.ref.startedAt).sort()).toEqual([1_000, 3_000]);
    expect(loadCareer().money).toBe(6_000);
    expect(readParkedHouse('home')?.name).toBe('Our home');
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('Home (backup)');
    expect(listKeptVersions()).toHaveLength(1);
    // The mode stored here stays.
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBe(JSON.stringify({ mode: 'game' }));

    const careerAfter = window.localStorage.getItem(CAREER_STORAGE_KEY);
    const again = restoreBackup(reread(text), current);
    expect(again.career).toBe(0);
    expect(again.library).toBe(0);
    expect(again.modeHouses ?? 0).toBe(0);
    expect(window.localStorage.getItem(CAREER_STORAGE_KEY)).toBe(careerAfter);
  });

  it('a Replace restore leaves the career, the main save’s mode stamp and the parked houses as they are', async () => {
    const text = await backupFromHere();
    reset();
    const ours: CareerState = { ...EMPTY_CAREER, money: 1_000, reputation: 5, history: [finished(9_000, 1_000)] };
    expect(saveCareer(ours)).toBe(true);
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'home' }));
    window.localStorage.setItem(MAIN_MODE_KEY, 'home');
    setShownMode('home');
    parkHouse('game', house('Our job', 4));
    const current = house('Our home', 1);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    const untouched = [CAREER_STORAGE_KEY, MAIN_MODE_KEY, parkedHouseKey('game'), parkedHouseKey('home'), STORAGE_KEY];
    const before = untouched.map((key) => window.localStorage.getItem(key));

    const plan = planReplace(reread(text), current, window.localStorage);
    for (const key of untouched) expect(plan.ops.some((op) => op.key === key)).toBe(false);
    expect(commitPlan(plan, window.localStorage).ok).toBe(true);

    expect(untouched.map((key) => window.localStorage.getItem(key))).toEqual(before);
    expect(loadCareer().history.map((entry) => entry.ref.startedAt)).toEqual([9_000]);
    // The file's parked home house is not put back by a Replace.
    expect(readParkedHouse('home')).toBeNull();
    // The mode is one of the backup's settings: a Replace makes it the file's,
    // and the next load's reconcileModeSave finishes the switch it implies.
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBe(JSON.stringify({ mode: 'game' }));
    resetAppModeForTests();
    resetModeGuardForTests();
    expect(reconcileModeSave()).toBe('game');
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')).toMatchObject({ name: 'Our job' });
    expect(readParkedHouse('home')?.name).toBe('Our home');
  });
});
