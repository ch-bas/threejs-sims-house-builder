// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOM_TEMPLATES } from '../constants';
import { INITIAL_LAYOUT } from '../initial-layout';
import { resetTourPhaseForTests, setTourPhase } from '../tour-session';
import {
  APP_MODE_KEY,
  getAppMode,
  getShowAllTools,
  isExistingPlayer,
  parseStoredAppMode,
  resetAppModeForTests,
  setAppMode,
  setShowAllTools,
  subscribeAppMode,
} from './app-mode';
import { getShownMode, MAIN_MODE_KEY, resetModeGuardForTests, saveBelongsElsewhere } from './mode-guard';

const HOUSE = 'standalone-room-organizer-layout';
const WELCOME = 'standalone-room-organizer-welcome-dismissed';

describe('app mode (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetTourPhaseForTests();
  });
  afterEach(() => {
    resetTourPhaseForTests();
  });

  it('validates the stored record and ignores anything else', () => {
    expect(parseStoredAppMode(null)).toBeNull();
    expect(parseStoredAppMode('game')).toBeNull();
    expect(parseStoredAppMode('{"mode":"career"}')).toBeNull();
    expect(parseStoredAppMode('[]')).toBeNull();
    expect(parseStoredAppMode('{"mode":"game","allTools":"yes"}')).toEqual({ mode: 'game' });
    expect(parseStoredAppMode('{"mode":"game","allTools":true}')).toEqual({ mode: 'game', allTools: true });
    expect(parseStoredAppMode('{"mode":"home","extra":1}')).toEqual({ mode: 'home' });
  });

  it('is null on a first visit and stores nothing by reading', () => {
    expect(getAppMode()).toBeNull();
    window.localStorage.setItem(HOUSE, JSON.stringify({ ...INITIAL_LAYOUT, id: 'fresh' }));
    resetAppModeForTests();
    expect(getAppMode()).toBeNull();
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBeNull();
  });

  it('puts existing players in Home builder without writing', () => {
    expect(isExistingPlayer('1', null)).toBe(true);
    expect(isExistingPlayer(null, '{broken')).toBe(true);
    expect(isExistingPlayer(null, JSON.stringify(ROOM_TEMPLATES.studio))).toBe(true);
    expect(isExistingPlayer(null, JSON.stringify(INITIAL_LAYOUT))).toBe(false);
    window.localStorage.setItem(HOUSE, JSON.stringify(ROOM_TEMPLATES.studio));
    expect(getAppMode()).toBe('home');
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBeNull();
  });

  it('stores the choice, keeps "show every tool" with it and tells subscribers', () => {
    const listener = vi.fn();
    const stop = subscribeAppMode(listener);
    setAppMode('game');
    expect(getAppMode()).toBe('game');
    expect(getShowAllTools()).toBe(false);
    setShowAllTools(true);
    expect(getShowAllTools()).toBe(true);
    setAppMode('home');
    setAppMode('game');
    expect(getShowAllTools()).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(APP_MODE_KEY)!)).toEqual({ mode: 'game', allTools: true });
    expect(listener).toHaveBeenCalledTimes(4);
    // The same choice again changes nothing.
    setAppMode('game');
    expect(listener).toHaveBeenCalledTimes(4);
    stop();
  });

  it('shows every tool outside game mode', () => {
    expect(getShowAllTools()).toBe(true);
    setAppMode('home');
    expect(getShowAllTools()).toBe(true);
  });

  it('a tour never writes the mode', () => {
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'home' }));
    setTourPhase('touring');
    setAppMode('game');
    expect(getAppMode()).toBe('game');
    expect(JSON.parse(window.localStorage.getItem(APP_MODE_KEY)!)).toEqual({ mode: 'home' });
  });

  it('follows another tab', () => {
    const listener = vi.fn();
    const stop = subscribeAppMode(listener);
    expect(getAppMode()).toBeNull();
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
    window.dispatchEvent(new StorageEvent('storage', { key: APP_MODE_KEY }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getAppMode()).toBe('game');
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('a first-visit read of an unparsable house does not throw', () => {
    window.localStorage.setItem(WELCOME, 'x');
    window.localStorage.setItem(HOUSE, '{"floors": 3}');
    expect(getAppMode()).toBe('home');
  });
});

describe('the first choice when storage refuses (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
  });
  afterEach(() => vi.restoreAllMocks());

  const refuse = (key: string) => {
    const real = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === key) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, k, v);
    });
  };

  it('stamps the save first, then stores the mode', () => {
    expect(setAppMode('game')).toBe(true);
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('game');
    expect(getShownMode()).toBe('game');
  });

  it('a refused stamp stores no mode: the choice lasts for the page, nothing reads as stale', () => {
    refuse(MAIN_MODE_KEY);
    expect(setAppMode('game')).toBe(false);
    expect(getAppMode()).toBe('game');
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBeNull();
    expect(getShownMode()).toBeNull();
    expect(saveBelongsElsewhere()).toBe(false);
  });

  it('a refused mode puts the stamp back', () => {
    window.localStorage.setItem(MAIN_MODE_KEY, 'home');
    refuse(APP_MODE_KEY);
    expect(setAppMode('game')).toBe(false);
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('home');
    expect(getAppMode()).toBe('game');
    expect(saveBelongsElsewhere()).toBe(false);
  });
});
