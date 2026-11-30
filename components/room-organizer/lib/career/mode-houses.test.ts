// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOM_TEMPLATES } from '../constants';
import { INITIAL_LAYOUT } from '../initial-layout';
import { saveLayout } from '../persistence';
import { APP_MODE_KEY, getAppMode, resetAppModeForTests } from './app-mode';
import { getShownMode, MAIN_MODE_KEY, resetModeGuardForTests, setShownMode } from './mode-guard';
import {
  commitModeSwitch,
  dropSwitchedCopy,
  hasParkedHouse,
  parkedHouseKey,
  parkHouse,
  readParkedHouse,
  reconcileModeSave,
  resetModeHousesForTests,
  settleParkedHouse,
  storedModeHouses,
} from './mode-houses';
import type { RoomLayout } from '../types';

const MAIN = 'standalone-room-organizer-layout';
const home: RoomLayout = { ...ROOM_TEMPLATES.studio, id: 'house-home', name: 'HOME-HOUSE' };
// Worked on: an untouched lot is never worth a recovered copy.
const game: RoomLayout = { ...INITIAL_LAYOUT, width: 9, id: 'house-game', name: 'GAME-HOUSE' };

const nameOf = (key: string): string | null => {
  const raw = window.localStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as RoomLayout).name;
};

/** Every place a house of this name is stored, recovered copies included. */
const copiesOf = (name: string): string[] =>
  Object.keys(window.localStorage).filter((key) => (window.localStorage.getItem(key) ?? '').includes(name));

function seed(mode: 'home' | 'game', main: RoomLayout, stamp: 'home' | 'game' | null = null): void {
  window.localStorage.setItem(MAIN, JSON.stringify(main));
  window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode }));
  if (stamp) window.localStorage.setItem(MAIN_MODE_KEY, stamp);
}

/** Storage that refuses writes to `refused` keys (as a full quota would). */
function refusing(refused: (key: string) => boolean): () => void {
  const real = Storage.prototype.setItem;
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
    if (refused(key)) throw new DOMException('full', 'QuotaExceededError');
    real.call(this, key, value);
  });
  return () => spy.mockRestore();
}

describe('each mode keeps its own house (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    resetModeHousesForTests();
  });
  afterEach(() => vi.restoreAllMocks());

  it('parks a house and reads it back through the schema', () => {
    expect(hasParkedHouse('home')).toBe(false);
    expect(parkHouse('home', home)).toBeNull();
    expect(readParkedHouse('home')?.id).toBe('house-home');
    expect(readParkedHouse('game')).toBeNull();
  });

  it('a switch writes everything before it says yes: park, stamp, save, mode', () => {
    seed('home', home);
    parkHouse('game', game);
    setShownMode('home');
    expect(commitModeSwitch('home', 'game', home, game)).toEqual({ ok: true });
    expect(nameOf(MAIN)).toBe('GAME-HOUSE');
    expect(nameOf(parkedHouseKey('home'))).toBe('HOME-HOUSE');
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('game');
    expect(getAppMode()).toBe('game');
    expect(getShownMode()).toBe('game');
    // The incoming copy stays until this tab's first save after the switch is read back.
    expect(hasParkedHouse('game')).toBe(true);
    expect(settleParkedHouse('game')).toBe(false);
    expect(dropSwitchedCopy('{"something":"else"}')).toBe(false);
    expect(hasParkedHouse('game')).toBe(true);
    const saved = saveLayout({ ...game, name: 'GAME-EDITED' });
    expect(saved.ok && dropSwitchedCopy(saved.json)).toBe(true);
    expect(hasParkedHouse('game')).toBe(false);
  });

  it('storage full for the incoming save: rolled back, mode and both houses as they were', () => {
    seed('home', home);
    parkHouse('game', game);
    setShownMode('home');
    const restore = refusing((key) => key === MAIN);
    const outcome = commitModeSwitch('home', 'game', home, game);
    restore();
    expect(outcome).toEqual({ ok: false, reason: 'quota' });
    expect(nameOf(MAIN)).toBe('HOME-HOUSE');
    expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
    expect(hasParkedHouse('home')).toBe(false);
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBeNull();
    expect(getAppMode()).toBe('home');
    expect(getShownMode()).toBe('home');
    // Not one house lost.
    expect(copiesOf('GAME-HOUSE').length).toBeGreaterThan(0);
    expect(copiesOf('HOME-HOUSE').length).toBeGreaterThan(0);
  });

  it('storage full for the park: nothing changes', () => {
    seed('home', home);
    parkHouse('game', game);
    setShownMode('home');
    const restore = refusing((key) => key === parkedHouseKey('home'));
    expect(commitModeSwitch('home', 'game', home, game)).toEqual({ ok: false, reason: 'quota' });
    restore();
    expect(nameOf(MAIN)).toBe('HOME-HOUSE');
    expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
    expect(getAppMode()).toBe('home');
  });

  it('the mode key refused: the save goes back first, then the stamp', () => {
    seed('home', home);
    parkHouse('game', game);
    setShownMode('home');
    const restore = refusing((key) => key === APP_MODE_KEY);
    expect(commitModeSwitch('home', 'game', home, game).ok).toBe(false);
    restore();
    expect(nameOf(MAIN)).toBe('HOME-HOUSE');
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBeNull();
    expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
    expect(getAppMode()).toBe('home');
  });

  it('refuses from a tab whose house is not the stamped mode’s (another tab switched)', () => {
    seed('game', game, 'game');
    parkHouse('home', home);
    setShownMode('home');
    expect(commitModeSwitch('home', 'game', home, INITIAL_LAYOUT)).toEqual({ ok: false, reason: 'otherTab' });
    expect(nameOf(MAIN)).toBe('GAME-HOUSE');
    expect(nameOf(parkedHouseKey('home'))).toBe('HOME-HOUSE');
  });

  it('a save holding another tab’s version is kept as a recovered copy, never parked as this house', () => {
    seed('home', { ...home, name: 'OTHER-TAB-VERSION' });
    setShownMode('home');
    expect(commitModeSwitch('home', 'game', home, { ...game, id: 'fresh' }).ok).toBe(true);
    expect(nameOf(parkedHouseKey('home'))).toBe('HOME-HOUSE');
    expect(copiesOf('OTHER-TAB-VERSION').some((key) => key.includes('recovery'))).toBe(true);
  });

  it('a tab that shows the other mode’s house can’t save over the save', () => {
    seed('game', game, 'game');
    setShownMode('home');
    expect(saveLayout(home)).toEqual({ ok: false, reason: 'otherMode' });
    expect(nameOf(MAIN)).toBe('GAME-HOUSE');
    setShownMode('game');
    expect(saveLayout(game).ok).toBe(true);
  });

  describe('reconcile before the saved house opens', () => {
    it('stamp and mode agree: nothing moves', () => {
      seed('home', home, 'home');
      parkHouse('game', game);
      expect(reconcileModeSave()).toBe('home');
      expect(nameOf(MAIN)).toBe('HOME-HOUSE');
      expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
    });

    it('interrupted after the stamp turned: the save is still the mode’s house', () => {
      seed('home', home, 'game');
      parkHouse('home', home);
      parkHouse('game', game);
      expect(reconcileModeSave()).toBe('home');
      expect(nameOf(MAIN)).toBe('HOME-HOUSE');
      expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('home');
      expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
      expect(hasParkedHouse('home')).toBe(false);
    });

    it('interrupted after the save, before the mode: the switch is undone', () => {
      seed('home', game, 'game');
      parkHouse('home', home);
      parkHouse('game', game);
      expect(reconcileModeSave()).toBe('home');
      expect(nameOf(MAIN)).toBe('HOME-HOUSE');
      expect(nameOf(parkedHouseKey('game'))).toBe('GAME-HOUSE');
      expect(hasParkedHouse('home')).toBe(false);
      expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('home');
    });

    it('a different copy already under the stamp’s mode is kept aside, not overwritten', () => {
      seed('home', { ...game, name: 'GAME-NEWER' }, 'game');
      parkHouse('home', home);
      parkHouse('game', { ...game, name: 'GAME-OLDER' });
      reconcileModeSave();
      expect(nameOf(MAIN)).toBe('HOME-HOUSE');
      expect(nameOf(parkedHouseKey('game'))).toBe('GAME-NEWER');
      expect(copiesOf('GAME-OLDER').some((key) => key.includes('recovery'))).toBe(true);
    });

    it('no house kept for the mode: the mode follows the save', () => {
      seed('home', game, 'game');
      expect(reconcileModeSave()).toBe('game');
      expect(getAppMode()).toBe('game');
      expect(nameOf(MAIN)).toBe('GAME-HOUSE');
    });

    it('no stamp (never switched): the save is the mode’s', () => {
      seed('game', game);
      expect(reconcileModeSave()).toBe('game');
      expect(nameOf(MAIN)).toBe('GAME-HOUSE');
    });
  });

  describe('settle', () => {
    it('drops the shown mode’s copy only when the save is that very house', () => {
      seed('game', game, 'game');
      parkHouse('game', game);
      expect(settleParkedHouse('game')).toBe(true);
      expect(hasParkedHouse('game')).toBe(false);
    });

    it('the same id with other content is not the same house', () => {
      seed('game', { ...game, name: 'Edited' }, 'game');
      parkHouse('game', game);
      expect(settleParkedHouse('game')).toBe(false);
      expect(hasParkedHouse('game')).toBe(true);
    });

    it('keeps an unreadable copy, and everything when the save is unreadable', () => {
      window.localStorage.setItem(parkedHouseKey('home'), '{nope');
      window.localStorage.setItem(MAIN, JSON.stringify(home));
      expect(settleParkedHouse('home')).toBe(false);
      parkHouse('game', game);
      window.localStorage.setItem(MAIN, '{nope');
      expect(settleParkedHouse('game')).toBe(false);
    });
  });

  it('lists the parked houses for a backup, as stored', () => {
    parkHouse('game', game);
    window.localStorage.setItem(parkedHouseKey('home'), '{nope');
    expect(storedModeHouses().map((entry) => entry.mode)).toEqual(['game']);
  });
});
