// @vitest-environment jsdom
// The player's own furniture (#1110) and the career: no level opens it, so game mode refuses it on every path.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CUSTOM_FURNITURE_TYPE } from '../custom-furniture';
import { careerLockRefusal } from './career-store';
import { NEVER_UNLOCKED, lockedText, typeLockedLevel } from './unlocks';

const mode = vi.hoisted(() => ({ current: null as 'game' | 'home' | null }));
vi.mock('./app-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./app-mode')>()),
  getAppMode: () => mode.current,
  setAppMode: () => undefined,
  subscribeAppMode: () => () => undefined,
}));

beforeEach(() => {
  localStorage.clear();
});

describe('the player’s own furniture in game mode (#1110)', () => {
  it('is locked at every reputation in game mode, open outside it', () => {
    expect(typeLockedLevel(CUSTOM_FURNITURE_TYPE, 'game', 0)).toBe(NEVER_UNLOCKED);
    expect(typeLockedLevel(CUSTOM_FURNITURE_TYPE, 'game', 1e9)).toBe(NEVER_UNLOCKED);
    expect(typeLockedLevel(CUSTOM_FURNITURE_TYPE, 'home', 0)).toBeNull();
    expect(typeLockedLevel(CUSTOM_FURNITURE_TYPE, null, 0)).toBeNull();
    expect(lockedText(NEVER_UNLOCKED)).toBe('Your own furniture can’t be placed in Game mode.');
  });

  it('refuses a paste, set or room copy holding one in game mode only', () => {
    mode.current = 'game';
    expect(careerLockRefusal(['chair', CUSTOM_FURNITURE_TYPE])).toBe('Your own furniture can’t be placed in Game mode.');
    expect(careerLockRefusal(['chair'])).toBeNull();
    mode.current = 'home';
    expect(careerLockRefusal([CUSTOM_FURNITURE_TYPE])).toBeNull();
  });
});
