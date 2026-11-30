// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAppMode, resetAppModeForTests, setAppMode } from '../lib/career/app-mode';
import { MAIN_MODE_KEY, registerSaveFlush, resetModeGuardForTests, setShownMode } from '../lib/career/mode-guard';
import { hasParkedHouse, parkedHouseKey, readParkedHouse, resetModeHousesForTests } from '../lib/career/mode-houses';
import { ROOM_TEMPLATES } from '../lib/constants';
import { isUntouched } from '../lib/restore-point';
import { useSwitchAppMode } from './use-app-mode';
import { layoutStore } from './use-layout-store';

const MAIN = 'standalone-room-organizer-layout';
const commitNow = vi.fn();
const clear = vi.fn();
const playCue = vi.fn();
let exploring = false;
vi.mock('../contexts', () => ({
  useRoomEditor: () => ({ actions: layoutStore.getState().actions, history: { commitNow, clear }, playCue }),
  useSelection: () => ({ selectOnly: () => {} }),
}));
vi.mock('./use-exploring', () => ({ useExploring: () => exploring, notWhileExploring: () => 'Not while exploring' }));

const savedName = (key: string): string | null => {
  const raw = window.localStorage.getItem(key);
  return raw === null ? null : (JSON.parse(raw) as { name: string }).name;
};

describe('switching Game ⇄ Home builder keeps both houses (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    resetModeHousesForTests();
    commitNow.mockClear();
    clear.mockClear();
    playCue.mockClear();
    exploring = false;
    const home = { ...ROOM_TEMPLATES.studio, id: 'house-home', name: 'HOME-HOUSE' };
    layoutStore.getState().actions.applyLayout(home);
    window.localStorage.setItem(MAIN, JSON.stringify(home));
    setAppMode('home');
    setShownMode('home');
  });
  afterEach(() => cleanup());

  it('parks the home, opens an empty lot for the game, and brings the home back', async () => {
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(true);
    });
    expect(getAppMode()).toBe('game');
    expect(readParkedHouse('home')?.name).toBe('HOME-HOUSE');
    expect(isUntouched(layoutStore.getState().layout)).toBe(true);
    // Saved before the screen changed, and stamped.
    expect(savedName(MAIN)).toBe(layoutStore.getState().layout.name);
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('game');
    expect(commitNow).toHaveBeenCalledTimes(1);
    // A history boundary: undo can't reach the home house from here.
    expect(clear).toHaveBeenCalledWith(layoutStore.getState().layout);

    layoutStore.getState().actions.setName('Client job');
    window.localStorage.setItem(MAIN, JSON.stringify(layoutStore.getState().layout));
    await act(async () => {
      expect(await result.current('home')).toBe(true);
    });
    expect(layoutStore.getState().layout.name).toBe('HOME-HOUSE');
    expect(savedName(MAIN)).toBe('HOME-HOUSE');
    expect(readParkedHouse('game')?.name).toBe('Client job');
  });

  it('saves a pending edit before parking, and refuses when it can’t', async () => {
    const flush = vi.fn(() => 'failed' as const);
    registerSaveFlush(flush);
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(false);
    });
    expect(flush).toHaveBeenCalled();
    expect(getAppMode()).toBe('home');
    expect(hasParkedHouse('home')).toBe(false);
    expect(playCue).toHaveBeenCalledWith('refused');
  });

  it('refuses and changes nothing when the house cannot be kept aside', async () => {
    const real = Storage.prototype.setItem;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === parkedHouseKey('home')) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, key, value);
    });
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(false);
    });
    setItem.mockRestore();
    expect(getAppMode()).toBe('home');
    expect(layoutStore.getState().layout.id).toBe('house-home');
    expect(savedName(MAIN)).toBe('HOME-HOUSE');
    expect(playCue).toHaveBeenCalledWith('refused');
  });

  it('refuses in EXPLORE', async () => {
    exploring = true;
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(false);
    });
    expect(getAppMode()).toBe('home');
  });

  it('refuses in a tab another tab switched under', async () => {
    window.localStorage.setItem(MAIN_MODE_KEY, 'game');
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(false);
    });
    expect(hasParkedHouse('home')).toBe(false);
    expect(playCue).toHaveBeenCalledWith('refused');
  });

  it('an unreadable parked house is kept as a recovered copy, never overwritten unseen', async () => {
    window.localStorage.setItem(parkedHouseKey('game'), '{nope');
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(true);
    });
    const recovered = Object.keys(window.localStorage).filter((key) => key.startsWith('standalone-room-organizer-layout-recovery'));
    expect(recovered.map((key) => window.localStorage.getItem(key))).toContain('{nope');
  });
});
