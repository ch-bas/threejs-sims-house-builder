// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { autoAnswerConfirms } from '../lib/__testfixtures__/confirm';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { createBackup } from '../lib/backup';
import { offerBackupReplace } from '../lib/backup-file';
import { FIRST_STEPS_STORAGE_KEY } from '../lib/first-steps';
import { createMemoryRecoveryVault, setRecoveryVaultForTests } from '../lib/replace-recovery';
import { useAchievements } from './use-achievements';
import { markFirstStep, resetFirstStepsForTests } from './use-first-steps';
import { useRecentColors } from './use-recent-colors';

// #707: settings a Replace restore wrote stick in the open tab. The hooks
// that keep a copy in memory read storage again, so their next write
// doesn't put this tab's old values back.

const ACHIEVEMENTS = 'standalone-room-organizer-achievements';
const RECENT = 'standalone-room-organizer-recent-colors';
const OPEN = makeLayout({ id: 'open', name: 'Open', floors: [makeFloor({ items: [] })] });
const NO_COLLISIONS = { floorIndex: 0, ids: new Set<string>() };

beforeEach(() => {
  localStorage.clear();
  resetFirstStepsForTests();
  setRecoveryVaultForTests(createMemoryRecoveryVault());
});

afterEach(() => {
  setRecoveryVaultForTests(undefined);
  localStorage.clear();
});

describe('after a Replace restore (#707)', () => {
  it('the open tab takes the replaced achievements, recent colours and first steps', async () => {
    localStorage.setItem(ACHIEVEMENTS, JSON.stringify(['old-goal']));
    localStorage.setItem(RECENT, JSON.stringify(['#aaaaaa']));
    localStorage.setItem(FIRST_STEPS_STORAGE_KEY, JSON.stringify({ card: 'offered', room: true, door: false, furnish: true, walk: false, share: false }));
    const achievements = renderHook(() => useAchievements(OPEN, NO_COLLISIONS));
    const colours = renderHook(() => useRecentColors());
    // This tab has read the first-steps record.
    markFirstStep('room');
    expect(achievements.result.current.unlocked.has('old-goal')).toBe(true);

    const backup = {
      ...createBackup(OPEN),
      settings: {
        [ACHIEVEMENTS]: JSON.stringify(['backup-goal']),
        [RECENT]: JSON.stringify(['#123456']),
        [FIRST_STEPS_STORAGE_KEY]: JSON.stringify({ card: 'dismissed', room: false, door: true, furnish: false, walk: false, share: false }),
      },
    };
    const answers = autoAnswerConfirms(true);
    await act(async () => {
      expect(await offerBackupReplace(JSON.stringify(backup), 'b.json', () => OPEN)).toBe(true);
    });
    answers.stop();

    expect([...achievements.result.current.unlocked]).toEqual(['backup-goal']);
    expect(colours.result.current.recent).toEqual(['#123456']);
    // The next step builds on the replaced record, not on this tab's old one.
    act(() => markFirstStep('walk'));
    expect(JSON.parse(localStorage.getItem(FIRST_STEPS_STORAGE_KEY) ?? '{}')).toEqual({
      card: 'dismissed',
      room: false,
      door: true,
      furnish: false,
      walk: true,
      share: false,
    });
    // A colour picked now joins the replaced list.
    act(() => colours.result.current.pushColor('#00ff00'));
    expect(JSON.parse(localStorage.getItem(RECENT) ?? '[]')).toEqual(['#00ff00', '#123456']);
  });
});
