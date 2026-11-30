// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { createBackup, describeRestore, parseBackup, restoreBackup } from '../backup';
import { listSavedLayouts } from '../library';
import { APP_MODE_KEY, resetAppModeForTests } from './app-mode';
import { MAIN_MODE_KEY, resetModeGuardForTests, setShownMode } from './mode-guard';
import { parkedHouseKey, parkHouse, readParkedHouse } from './mode-houses';
import type { RoomLayout } from '../types';

const MAIN = 'standalone-room-organizer-layout';

function house(name: string, items: number): RoomLayout {
  return makeLayout({
    id: `house-${name}`,
    name,
    floors: [makeFloor({ items: Array.from({ length: items }, (_, index) => makeItem({ id: `${name}-${index}`, position: { x: index, z: 0 } })) })],
  });
}

const reread = (text: string) => {
  const parsed = parseBackup(text);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.bundle;
};

describe('backups carry the other mode’s house and the mode (#1036)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
  });

  it('writes the parked house and the mode, and reads them back', () => {
    const home = house('Home', 2);
    window.localStorage.setItem(MAIN, JSON.stringify(home));
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'home' }));
    parkHouse('game', house('Job', 3));
    const text = JSON.stringify(createBackup(home));
    const bundle = reread(text);
    expect(bundle.modeHouses.map((entry) => [entry.mode, entry.layout.name])).toEqual([['game', 'Job']]);
    expect(bundle.settings[APP_MODE_KEY]).toBe(JSON.stringify({ mode: 'home' }));
  });

  it('restores into the empty slot of the mode not on screen', () => {
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
    parkHouse('game', house('Job', 3));
    const text = JSON.stringify(createBackup(house('Home', 2)));
    window.localStorage.clear();
    resetAppModeForTests();
    const current = house('Fresh', 1);
    window.localStorage.setItem(MAIN, JSON.stringify(current));
    setShownMode('home');
    const report = restoreBackup(reread(text), current);
    expect(readParkedHouse('game')?.name).toBe('Job');
    expect(report.modeHouses).toBe(1);
    expect(describeRestore(report)).toMatch(/the other mode’s house/);
  });

  it('never writes over a parked house: a different one goes to the library', () => {
    parkHouse('game', house('Job', 3));
    const text = JSON.stringify(createBackup(house('Home', 2)));
    parkHouse('game', house('Other job', 4));
    setShownMode('home');
    const report = restoreBackup(reread(text), house('Home', 2));
    expect(readParkedHouse('game')?.name).toBe('Other job');
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('Job (backup)');
    expect(report.library).toBeGreaterThan(0);
    // The same file again adds nothing.
    const again = restoreBackup(reread(text), house('Home', 2));
    expect(again.library).toBe(0);
  });

  it('the shown mode’s house from a file goes to the library, never into its slot', () => {
    window.localStorage.setItem(parkedHouseKey('home'), JSON.stringify(house('Old home', 2)));
    const text = JSON.stringify(createBackup(house('Game now', 1)));
    window.localStorage.clear();
    setShownMode('home');
    restoreBackup(reread(text), house('Home now', 1));
    expect(window.localStorage.getItem(parkedHouseKey('home'))).toBeNull();
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('Old home (backup)');
  });

  it('a mode restored onto a browser without one stamps the save with the mode it had', () => {
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
    const text = JSON.stringify(createBackup(house('Job', 1)));
    window.localStorage.clear();
    resetAppModeForTests();
    window.localStorage.setItem(MAIN, JSON.stringify(house('Home', 2)));
    restoreBackup(reread(text), house('Home', 2));
    expect(window.localStorage.getItem(APP_MODE_KEY)).toBe(JSON.stringify({ mode: 'game' }));
    expect(window.localStorage.getItem(MAIN_MODE_KEY)).toBe('home');
  });

  it('puts the main house back as its mode’s house: a game house restored where the home builder shows', () => {
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'game' }));
    setShownMode('game');
    parkHouse('home', house('Home', 2));
    const job = house('Job', 3);
    const text = JSON.stringify(createBackup(job));
    expect(reread(text).mainMode).toBe('game');
    // A fresh browser, on the home builder.
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    const current = house('Fresh', 1);
    window.localStorage.setItem(MAIN, JSON.stringify(current));
    setShownMode('home');
    const report = restoreBackup(reread(text), current);
    expect(readParkedHouse('game')?.name).toBe('Job');
    expect(listSavedLayouts().map((entry) => entry.name)).not.toContain('Job');
    expect(report.modeHouses).toBe(1);
    // The home house the file parked is the shown mode's here: the library keeps it.
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('Home (backup)');
    // The notice says where it went.
    expect(report.filedModeHouses).toEqual([{ mode: 'home', name: 'Home (backup)' }]);
    expect(describeRestore(report)).toContain('Your home-builder house from the backup was added to Saved layouts as “Home (backup)”.');
    // The same file again adds nothing.
    expect(restoreBackup(reread(text), current).modeHouses).toBe(0);
  });

  it('names where the shown mode’s main house went: the library, not its slot', () => {
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'home' }));
    setShownMode('home');
    const text = JSON.stringify(createBackup(house('My Home', 2)));
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    const current = house('Fresh', 1);
    window.localStorage.setItem(MAIN, JSON.stringify(current));
    // This browser chose the home builder: modes matter here.
    window.localStorage.setItem(APP_MODE_KEY, JSON.stringify({ mode: 'home' }));
    setShownMode('home');
    const report = restoreBackup(reread(text), current);
    expect(window.localStorage.getItem(parkedHouseKey('home'))).toBeNull();
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('My Home (backup)');
    expect(describeRestore(report)).toContain('Your home-builder house from the backup was added to Saved layouts as “My Home (backup)”.');
  });

  it('keeps the old wording for a plain backup restored in a plain browser', () => {
    // A browser that never chose a mode: no mode setting, no stamp, no career, no parked house.
    const text = JSON.stringify(createBackup(house('My Home', 2)));
    expect(reread(text).modeHouses).toHaveLength(0);
    window.localStorage.clear();
    resetAppModeForTests();
    resetModeGuardForTests();
    const current = house('Fresh', 1);
    window.localStorage.setItem(MAIN, JSON.stringify(current));
    const report = restoreBackup(reread(text), current);
    expect(listSavedLayouts().map((entry) => entry.name)).toContain('My Home (backup)');
    expect(report.filedModeHouses).toEqual([]);
    expect(describeRestore(report)).toBe('Added 1 saved layout. Nothing here was replaced or deleted.');
  });

  it('names a game house that went to the library because its slot was taken', () => {
    parkHouse('game', house('Job', 3));
    const text = JSON.stringify(createBackup(house('Home', 2)));
    parkHouse('game', house('Other job', 4));
    setShownMode('home');
    const report = restoreBackup(reread(text), house('Home', 2));
    expect(describeRestore(report)).toContain('Your game house from the backup was added to Saved layouts as “Job (backup)”.');
  });

  it('a file without the main house’s mode reads it from the mode it was saved in', () => {
    const text = JSON.stringify({ ...createBackup(house('Job', 1)), mainMode: undefined, settings: { [APP_MODE_KEY]: JSON.stringify({ mode: 'game' }) } });
    expect(reread(text).mainMode).toBe('game');
  });
});
