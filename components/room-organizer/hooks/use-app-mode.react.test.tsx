// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAppMode, resetAppModeForTests, setAppMode } from '../lib/career/app-mode';
import { hasParkedHouse, parkedHouseKey, readParkedHouse } from '../lib/career/mode-houses';
import { ROOM_TEMPLATES } from '../lib/constants';
import { isUntouched } from '../lib/restore-point';
import { useSwitchAppMode } from './use-app-mode';
import { layoutStore } from './use-layout-store';

const commitNow = vi.fn();
const playCue = vi.fn();
vi.mock('../contexts', () => ({
  useRoomEditor: () => ({ actions: layoutStore.getState().actions, history: { commitNow }, playCue }),
  useSelection: () => ({ selectOnly: () => {} }),
}));

describe('switching Game ⇄ Home builder keeps both houses (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    commitNow.mockClear();
    playCue.mockClear();
    layoutStore.getState().actions.applyLayout({ ...ROOM_TEMPLATES.studio, id: 'house-home' });
    setAppMode('home');
  });
  afterEach(() => cleanup());

  it('parks the home, opens an empty lot for the game, and brings the home back', async () => {
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(true);
    });
    expect(getAppMode()).toBe('game');
    expect(readParkedHouse('home')?.id).toBe('house-home');
    expect(isUntouched(layoutStore.getState().layout)).toBe(true);
    expect(commitNow).toHaveBeenCalledTimes(1);

    // Work in the game, then back home.
    layoutStore.getState().actions.setName('Client job');
    const gameId = layoutStore.getState().layout.id;
    await act(async () => {
      expect(await result.current('home')).toBe(true);
    });
    expect(getAppMode()).toBe('home');
    expect(layoutStore.getState().layout.id).toBe('house-home');
    expect(readParkedHouse('game')?.name).toBe('Client job');
    expect(readParkedHouse('game')?.id).toBe(gameId);

    // And to the game again: the job is where it was.
    await act(async () => {
      await result.current('game');
    });
    expect(layoutStore.getState().layout.name).toBe('Client job');
  });

  it('refuses and changes nothing when the house cannot be kept aside', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key) => {
      if (key === parkedHouseKey('home')) throw new DOMException('full', 'QuotaExceededError');
    });
    const { result } = renderHook(() => useSwitchAppMode());
    await act(async () => {
      expect(await result.current('game')).toBe(false);
    });
    setItem.mockRestore();
    expect(getAppMode()).toBe('home');
    expect(layoutStore.getState().layout.id).toBe('house-home');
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
    expect(recovered.length).toBe(1);
    expect(window.localStorage.getItem(recovered[0]!)).toBe('{nope');
  });
});
