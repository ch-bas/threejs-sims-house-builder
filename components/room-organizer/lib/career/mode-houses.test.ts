// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { ROOM_TEMPLATES } from '../constants';
import { INITIAL_LAYOUT } from '../initial-layout';
import { hasParkedHouse, parkedHouseKey, parkHouse, readParkedHouse, settleParkedHouse } from './mode-houses';
import type { RoomLayout } from '../types';

const MAIN = 'standalone-room-organizer-layout';
const home: RoomLayout = { ...ROOM_TEMPLATES.studio, id: 'house-home' };
const game: RoomLayout = { ...INITIAL_LAYOUT, id: 'house-game', name: 'Job' };

describe('each mode keeps its own house (#1036)', () => {
  beforeEach(() => window.localStorage.clear());

  it('parks a house and reads it back through the schema', () => {
    expect(hasParkedHouse('home')).toBe(false);
    expect(parkHouse('home', home)).toBeNull();
    expect(hasParkedHouse('home')).toBe(true);
    const back = readParkedHouse('home');
    expect(back?.id).toBe('house-home');
    expect(back?.floors[0]?.items.length).toBe(home.floors[0]?.items.length);
    expect(readParkedHouse('game')).toBeNull();
  });

  it('an unreadable parked house reads as none but still counts as there', () => {
    window.localStorage.setItem(parkedHouseKey('game'), '{nope');
    expect(readParkedHouse('game')).toBeNull();
    expect(hasParkedHouse('game')).toBe(true);
  });

  it('says why a park was refused, and changes nothing', () => {
    const full: Storage = {
      ...window.localStorage,
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
      removeItem: () => {},
      key: () => null,
      length: 0,
      clear: () => {},
    };
    expect(parkHouse('home', home, full)).toBe('quota');
  });

  it('keeps the shown mode’s copy until the main save holds that house', () => {
    // Switching home → game: home parked, then game's parked copy opened.
    parkHouse('home', home);
    parkHouse('game', game);
    window.localStorage.setItem(MAIN, JSON.stringify(home)); // the autosave has not landed yet
    expect(settleParkedHouse('game')).toBe(false);
    expect(hasParkedHouse('game')).toBe(true);
    // The autosave lands, with an edit made since.
    window.localStorage.setItem(MAIN, JSON.stringify({ ...game, name: 'Job, edited' }));
    expect(settleParkedHouse('game')).toBe(true);
    expect(hasParkedHouse('game')).toBe(false);
    expect(hasParkedHouse('home')).toBe(true);
  });

  it('two copies of one house: the id alone is not proof', () => {
    const copy: RoomLayout = { ...game, id: 'house-home', name: 'Copy' };
    parkHouse('home', home);
    parkHouse('game', copy);
    window.localStorage.setItem(MAIN, JSON.stringify(home));
    expect(settleParkedHouse('game')).toBe(false);
  });

  it('keeps an unreadable copy, and keeps everything when the main save is unreadable', () => {
    window.localStorage.setItem(parkedHouseKey('home'), '{nope');
    window.localStorage.setItem(MAIN, JSON.stringify(home));
    expect(settleParkedHouse('home')).toBe(false);
    parkHouse('game', game);
    window.localStorage.setItem(MAIN, '{nope');
    expect(settleParkedHouse('game')).toBe(false);
  });
});
