// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFirstStepsForTests } from '../hooks/use-first-steps';
import { getAppMode, resetAppModeForTests } from '../lib/career/app-mode';
import { ROOM_TEMPLATES } from '../lib/constants';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { snapshotBeforeReplace } from '../lib/restore-point';
import { isReturningVisit, opensOnStartChooser, WelcomeBanner } from './welcome-banner';

const loadTemplate = vi.fn((_template: unknown) => Promise.resolve(true));
vi.mock('../hooks/use-load-template', () => ({ useLoadTemplate: () => loadTemplate }));
const startQuickJob = vi.fn(() => Promise.resolve(true));
vi.mock('../hooks/use-quick-job', () => ({ startQuickJob: () => startQuickJob() }));
vi.mock('./plan-thumb', () => ({ PlanThumb: () => null }));
vi.mock('./language-picker', () => ({ LanguageSelect: () => <p>language select</p> }));

const MODE_KEY = 'standalone-room-organizer-app-mode';

/** The chooser's first question (#1036): Home builder leads to the starts. */
function chooseHome(): void {
  fireEvent.click(screen.getByRole('button', { name: /Just build a home/i }));
}

const DISMISSED = 'standalone-room-organizer-welcome-dismissed';

describe('WelcomeBanner start chooser (#721)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    loadTemplate.mockClear();
    startQuickJob.mockClear();
    resetFirstStepsForTests();
    resetAppModeForTests();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('offers an empty start, a surprise and every template on first run', () => {
    render(<WelcomeBanner />);
    chooseHome();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/Start empty/i);
    expect(dialog.textContent).toMatch(/Surprise me/i);
    for (const template of Object.values(ROOM_TEMPLATES)) {
      expect(screen.getByRole('button', { name: template.name })).toBeTruthy();
    }
  });

  // #934: a house file dropped on the chooser answers it.
  it('takes a dropped file and closes once a house is loaded some other way', () => {
    render(<WelcomeBanner />);
    expect(screen.getByRole('dialog').getAttribute('data-file-drop')).toBe('open');
    act(() => snapshotBeforeReplace(INITIAL_LAYOUT));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.localStorage.getItem(DISMISSED)).toBe('1');
  });

  it('starts empty without loading anything, and stays closed', () => {
    render(<WelcomeBanner />);
    chooseHome();
    fireEvent.click(screen.getByRole('button', { name: /Start empty/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(loadTemplate).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(DISMISSED)).toBe('1');
    // The First steps card follows any start.
    expect(JSON.parse(window.localStorage.getItem('standalone-room-organizer-first-steps')!).card).toBe('offered');
  });

  it('loads the picked template through the load path and closes', () => {
    render(<WelcomeBanner />);
    chooseHome();
    fireEvent.click(screen.getByRole('button', { name: 'Kitchen' }));
    expect(loadTemplate).toHaveBeenCalledWith(ROOM_TEMPLATES.kitchen);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('surprises with one of the templates', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    render(<WelcomeBanner />);
    chooseHome();
    fireEvent.click(screen.getByRole('button', { name: /Surprise me with a template/i }));
    expect(loadTemplate).toHaveBeenCalledTimes(1);
    expect(Object.values(ROOM_TEMPLATES)).toContain(loadTemplate.mock.calls[0]![0]);
  });

  it('does not open on a share link, or over a house the player built', () => {
    expect(opensOnStartChooser(null, '#layout=2.abc', null)).toBe(false);
    const built = { ...ROOM_TEMPLATES.kitchen, id: 'house-built' };
    expect(opensOnStartChooser(null, '', JSON.stringify(built))).toBe(false);
    expect(opensOnStartChooser(null, '', '{not json')).toBe(false);
    expect(opensOnStartChooser(null, '', null)).toBe(true);
    expect(opensOnStartChooser('1', '', null)).toBe(false);
  });

  it('opens over the untouched starting house', () => {
    window.localStorage.setItem('standalone-room-organizer-layout', JSON.stringify({ ...INITIAL_LAYOUT, id: 'house-fresh' }));
    render(<WelcomeBanner />);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('stays closed over a saved house with the flag cleared', () => {
    window.localStorage.setItem('standalone-room-organizer-layout', JSON.stringify(ROOM_TEMPLATES.studio));
    render(<WelcomeBanner />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a returning visit needs a built house and the chooser answered (#931)', () => {
    expect(isReturningVisit()).toBe(false);
    // The untouched starting house: the chooser still opens over it.
    window.localStorage.setItem('standalone-room-organizer-layout', JSON.stringify({ ...INITIAL_LAYOUT, id: 'house-fresh' }));
    expect(isReturningVisit()).toBe(false);
    window.localStorage.setItem(DISMISSED, '1');
    expect(isReturningVisit()).toBe(true);
    window.localStorage.clear();
    window.localStorage.setItem('standalone-room-organizer-layout', JSON.stringify(ROOM_TEMPLATES.studio));
    expect(isReturningVisit()).toBe(true);
  });

  it('asks the language and Game or Home builder first (#1036)', () => {
    render(<WelcomeBanner />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/language select/);
    expect(dialog.textContent).toMatch(/How would you like to start/);
    expect(screen.queryByRole('button', { name: /Start empty/i })).toBeNull();
    chooseHome();
    expect(getAppMode()).toBe('home');
    expect(JSON.parse(window.localStorage.getItem(MODE_KEY)!)).toEqual({ mode: 'home' });
    // Back to the question, and the game this time.
    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(startQuickJob).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Play the game/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getAppMode()).toBe('game');
    // The game starts on the quick first job (#1029).
    expect(startQuickJob).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(DISMISSED)).toBe('1');
    expect(loadTemplate).not.toHaveBeenCalled();
    // The building tips are the home builder's.
    expect(window.localStorage.getItem('standalone-room-organizer-first-steps')).toBeNull();
  });

  it('closed unanswered is Home builder, the app as it was', () => {
    render(<WelcomeBanner />);
    fireEvent.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getAppMode()).toBe('home');
  });

  it('does not show once dismissed', () => {
    window.localStorage.setItem(DISMISSED, '1');
    render(<WelcomeBanner />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
