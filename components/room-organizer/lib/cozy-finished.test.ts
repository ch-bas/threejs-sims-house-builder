// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_SETTINGS_KEYS } from './backup';
import {
  COZY_FINISHED_KEY,
  getCozyFinished,
  markCozyFinished,
  parseCozyFinished,
  resetCozyFinishedCache,
  serializeCozyFinished,
  clearCozyPhotoMoment,
  isCozyPhotoMoment,
  setCozyPhotoMoment,
  subscribeCozyFinished,
} from './cozy-finished';
import { enterPhotoMode, leavePhotoMode } from './photo-mode';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';

beforeEach(() => {
  localStorage.clear();
  resetTourPhaseForTests();
  setTourPhase('none');
  resetCozyFinishedCache();
});

afterEach(() => {
  resetTourPhaseForTests();
  resetCozyFinishedCache();
});

describe('finished cosy prompts (#1124)', () => {
  it('reads only a list of known prompt ids', () => {
    expect([...parseCozyFinished(null)]).toEqual([]);
    expect([...parseCozyFinished('not json')]).toEqual([]);
    expect([...parseCozyFinished('{"home-office":true}')]).toEqual([]);
    expect([...parseCozyFinished('["home-office","nope",3,null,"reading-nook","home-office"]')]).toEqual(['home-office', 'reading-nook']);
    expect([...parseCozyFinished(`[${'"x",'.repeat(2000)}"home-office"]`)]).toEqual([]);
  });

  it('writes known ids in the prompts’ order', () => {
    expect(serializeCozyFinished(new Set(['reading-nook', 'home-office', 'nope']))).toBe('["home-office","reading-nook"]');
  });

  it('remembers a finished prompt in the one key, once', () => {
    let calls = 0;
    const stop = subscribeCozyFinished(() => {
      calls += 1;
    });
    const first = markCozyFinished('garden-nook');
    expect(first.has('garden-nook')).toBe(true);
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBe('["garden-nook"]');
    expect(markCozyFinished('garden-nook')).toBe(first);
    expect(markCozyFinished('nope')).toBe(first);
    expect(calls).toBe(1);
    stop();
    resetCozyFinishedCache();
    expect([...getCozyFinished()]).toEqual(['garden-nook']);
  });

  it('neither reads nor writes storage in a shared-link tour', () => {
    localStorage.setItem(COZY_FINISHED_KEY, '["home-office"]');
    setTourPhase('touring');
    resetCozyFinishedCache();
    expect(getCozyFinished().size).toBe(0);
    expect(markCozyFinished('reading-nook').has('reading-nook')).toBe(true);
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBe('["home-office"]');
  });

  it('keeps the stored list after a tour is kept (the empty tour cache never overwrites it)', () => {
    localStorage.setItem(COZY_FINISHED_KEY, '["home-office","reading-nook"]');
    setTourPhase('touring');
    resetCozyFinishedCache();
    // Read while touring: the page's own empty set is cached.
    expect(getCozyFinished().size).toBe(0);
    // Keep a copy: the tour ends without a reload.
    setTourPhase('kept');
    expect([...getCozyFinished()]).toEqual(['home-office', 'reading-nook']);
    markCozyFinished('garden-nook');
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBe('["home-office","reading-nook","garden-nook"]');
  });

  it('merges what another tab stored before writing', () => {
    expect(getCozyFinished().size).toBe(0);
    localStorage.setItem(COZY_FINISHED_KEY, '["tiny-bathroom"]');
    const next = markCozyFinished('guest-room');
    expect([...next].sort()).toEqual(['guest-room', 'tiny-bathroom']);
    expect(localStorage.getItem(COZY_FINISHED_KEY)).toBe('["tiny-bathroom","guest-room"]');
  });

  it('rides backups as a setting', () => {
    expect(BACKUP_SETTINGS_KEYS).toContain(COZY_FINISHED_KEY);
  });

  it('keeps the photo moment for one stay in photo mode', () => {
    expect(isCozyPhotoMoment()).toBe(false);
    setCozyPhotoMoment();
    expect(isCozyPhotoMoment()).toBe(true);
    enterPhotoMode();
    expect(isCozyPhotoMoment()).toBe(true);
    leavePhotoMode();
    expect(isCozyPhotoMoment()).toBe(false);
    enterPhotoMode();
    expect(isCozyPhotoMoment()).toBe(false);
    leavePhotoMode();
  });

  it('ends the moment once a photo is taken', () => {
    setCozyPhotoMoment();
    enterPhotoMode();
    clearCozyPhotoMoment();
    expect(isCozyPhotoMoment()).toBe(false);
    leavePhotoMode();
  });
});
