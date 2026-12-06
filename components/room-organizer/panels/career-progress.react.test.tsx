// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { layoutStore } from '../hooks/use-layout-store';
import { autoAnswerConfirms, type AutoAnswer } from '../lib/__testfixtures__/confirm';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { EMPTY_CAREER, finishCommission, finishedHouseKey, loadCareer, resetCareerStoreForTests, resolveFinishedHouses, saveCareer } from '../lib/career/career-store';
import { cancelPendingConfirms } from '../lib/confirm-dialog';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { deleteNamedLayout, listSavedLayouts, loadNamedLayout, saveNamedLayout } from '../lib/library';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { CareerPanel } from './career-panel';
import { CatalogStrip } from './catalog-strip';
import { FloorSwitcher } from './floor-switcher';
import type { AppMode, CareerState } from '../lib/career/types';
import type { RoomLayout } from '../lib/types';
import type { ReactNode } from 'react';

vi.mock('../lib/sounds', () => ({ playSound: vi.fn() }));
vi.mock('../lib/haptics', () => ({ cueHaptic: vi.fn() }));
vi.mock('./plan-thumb', () => ({ PlanThumb: () => null }));
// jsdom's Blob can't stream, so the link is made up here; lib/share.test.ts covers the codec.
vi.mock('../lib/share', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/share')>();
  return {
    ...actual,
    encodeShareUrl: vi.fn((layout: RoomLayout, origin: string) => Promise.resolve({ url: `${origin}#layout=v2.${layout.id}`, strippedFloorPlan: false })),
  };
});

const mode: { current: AppMode | null } = { current: 'game' };
vi.mock('../lib/career/app-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/career/app-mode')>()),
  getAppMode: () => mode.current,
  setAppMode: () => undefined,
  subscribeAppMode: () => () => undefined,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let notices: Notice[] = [];
let stopNotices: () => void = () => undefined;
let confirms: AutoAnswer | null = null;

beforeEach(() => {
  window.localStorage.clear();
  resetCareerStoreForTests();
  window.matchMedia = ((query: string) => ({
    media: query,
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  notices = [];
  stopNotices = subscribeNotices((notice) => notices.push(notice));
  mode.current = 'game';
  layoutStore.setState({ layout: makeLayout({ id: 'open' }), activeFloorIndex: 0 });
});

afterEach(() => {
  confirms?.stop();
  confirms = null;
  cancelPendingConfirms();
  cleanup();
  stopNotices();
  vi.unstubAllGlobals();
  resetTourPhaseForTests();
});

function withView(children: ReactNode) {
  return <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>{children}</EditorViewProvider>;
}

describe('locked catalogue tiles (#1026)', () => {
  it('show their level in game mode and refuse placement, saying why', () => {
    const onAdd = vi.fn();
    render(withView(<CatalogStrip category="tables" onAdd={onAdd} />));
    const locked = screen.getByRole('button', { name: /^round dining table/i });
    expect(locked.getAttribute('aria-disabled')).toBe('true');
    expect(locked.parentElement?.textContent).toContain('Lv 3');
    act(() => {
      fireEvent.click(locked);
    });
    expect(onAdd).not.toHaveBeenCalled();
    expect(notices.map((notice) => notice.message)).toEqual(['Unlocks at architect level 3. Finish commissions to earn reputation.']);
    // A starter piece places as ever.
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^desk/i }));
    });
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('open once the reputation reaches their level', () => {
    saveCareer({ ...EMPTY_CAREER, reputation: 80 });
    const onAdd = vi.fn();
    render(withView(<CatalogStrip category="tables" onAdd={onAdd} />));
    const tile = screen.getByRole('button', { name: /^round dining table/i });
    expect(tile.getAttribute('aria-disabled')).toBeNull();
    expect(document.querySelector('.pc-career-lock')).toBeNull();
  });

  it('are never locked in free build', () => {
    mode.current = 'home';
    const onAdd = vi.fn();
    render(withView(<CatalogStrip category="tables" onAdd={onAdd} />));
    expect(document.querySelector('.pc-career-lock')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^round dining table/i }));
    });
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});

describe('the storey limit (#1026)', () => {
  it('holds a new career to one storey in game mode, naming the level that allows more', () => {
    render(withView(<FloorSwitcher />));
    // Clone and Add both.
    const buttons = screen.getAllByTitle('More storeys at architect level 2.');
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('leaves free build at the app’s own limit', () => {
    mode.current = 'home';
    render(withView(<FloorSwitcher />));
    expect((screen.getByTitle('Add a new empty floor') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('the career panel (#1025)', () => {
  const job = makeLayout({ id: 'job', name: 'Okafor house', commission: { id: 'c-7-1', seed: 7, level: 1, startedAt: 1 }, floors: [makeFloor({ items: [makeItem({ id: 'sofa' })] })] });

  function seedCareer(): CareerState {
    const saved = saveNamedLayout({ ...job, commission: { id: 'c-1-1', seed: 1, level: 1, startedAt: 5 } } as RoomLayout, 'Okafor house');
    if (!saved.ok) throw new Error('library');
    const state: CareerState = {
      ...EMPTY_CAREER,
      money: 4_100,
      reputation: 20,
      history: [
        { ref: { id: 'c-1-1', seed: 1, level: 1, startedAt: 5 }, stars: 3, score: 92, paid: 4_100, reputationDelta: 20, libraryId: saved.entry.id, finishedAt: Date.UTC(2026, 10, 20) },
      ],
    };
    saveCareer(state);
    return state;
  }

  it('shows earnings, level, the way to the next one and the finished houses', () => {
    seedCareer();
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={() => undefined} />));
    expect(screen.getByText('$4,100', { selector: 'dd' })).toBeTruthy();
    expect(screen.getByText('Level 1')).toBeTruthy();
    expect(screen.getAllByText('20 of 30 reputation to level 2').length).toBeGreaterThan(0);
    expect(screen.getByText(/Level 2 opens: narrow terrace lots, up to 2 storeys, clients with 3 wishes/)).toBeTruthy();
    expect(screen.getByText('Okafor house')).toBeTruthy();
    expect(screen.getByRole('img', { name: '3 of 3 stars' })).toBeTruthy();
    expect(screen.getByText('+20 reputation')).toBeTruthy();
  });

  it('says so while no house is finished', () => {
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={() => undefined} />));
    expect(screen.getByText(/No houses handed over yet/)).toBeTruthy();
  });

  it('opens a copy as a new library entry, without the brief, through the load path', async () => {
    seedCareer();
    confirms = autoAnswerConfirms(true);
    const onLoad = vi.fn();
    const busy = makeLayout({ id: 'busy', floors: [makeFloor({ items: [makeItem({ id: 'chair' })] })] });
    render(withView(<CareerPanel currentLayout={busy} onLoad={onLoad} />));
    fireEvent.click(screen.getByRole('button', { name: 'Open a copy of “Okafor house”' }));
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));
    const opened = onLoad.mock.calls[0]![0] as RoomLayout & { commission?: unknown };
    expect(opened.name).toBe('Okafor house (copy)');
    expect(opened.commission).toBeUndefined();
    expect(confirms.asked).toHaveLength(1);
    const names = listSavedLayouts().map((entry) => entry.name).sort();
    expect(names).toEqual(['Okafor house', 'Okafor house (copy)']);
    // The finished house itself is unchanged.
    const original = listSavedLayouts().find((entry) => entry.name === 'Okafor house')!;
    expect((loadNamedLayout(original.id) as RoomLayout & { commission?: unknown }).name).toBe('Okafor house');
  });

  it('opens a house read-only as a share-link tour in a new tab', async () => {
    seedCareer();
    const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() };
    vi.stubGlobal('open', vi.fn(() => tab));
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={() => undefined} />));
    fireEvent.click(screen.getByRole('button', { name: 'View “Okafor house”' }));
    await waitFor(() => expect(tab.location.href).toContain('#layout=v2.job'));
    expect(tab.opener).toBeNull();
  });

  it('says when the saved house is gone instead of offering to open it', () => {
    const state = seedCareer();
    window.localStorage.removeItem(`standalone-room-organizer-library:${state.history[0]!.libraryId}`);
    window.localStorage.setItem('standalone-room-organizer-library:_index', JSON.stringify({ entries: [] }));
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={() => undefined} />));
    expect(screen.getByText('Its saved house was deleted.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open a copy/ })).toBeNull();
  });

  it('opens no copy during a share-link tour', async () => {
    seedCareer();
    setTourPhase('touring');
    confirms = autoAnswerConfirms(true);
    const onLoad = vi.fn();
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={onLoad} />));
    fireEvent.click(screen.getByRole('button', { name: 'Open a copy of “Okafor house”' }));
    await waitFor(() => expect(notices.map((notice) => notice.message)).toContain("Your career isn't saved while you look round a shared house."));
    expect(confirms.asked).toHaveLength(0);
    expect(onLoad).not.toHaveBeenCalled();
    expect(listSavedLayouts()).toHaveLength(1);
  });

  it('says the house is gone once another house holds its slot', () => {
    const state = seedCareer();
    saveCareer({ ...state, history: [{ ...state.history[0]!, houseId: 'job' }] });
    saveNamedLayout(makeLayout({ id: 'someone-else', name: 'Okafor house' }), 'Okafor house');
    render(withView(<CareerPanel currentLayout={layoutStore.getState().layout} onLoad={() => undefined} />));
    expect(screen.getByText('Its saved house was deleted.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open a copy/ })).toBeNull();
  });

  it('gives the copy a house of its own, so its later edits never stand in for the rated house (R6c, R6d)', async () => {
    const commission = {
      id: 'c-7-1', seed: 7, level: 1, householdKey: 'hh0', residents: [], wishes: [],
      lot: { kind: 'starter' as const, width: 8, depth: 6, floors: 1 }, budget: 20_000, fee: 4_000,
    };
    const done = finishCommission({ layout: job, commission, ref: { id: 'c-7-1', seed: 7, level: 1, startedAt: 1 }, result: { stars: 3, score: 90, wishes: [], findings: [], events: [], leftover: 0 }, name: 'Okafor house' });
    if (!done.ok) throw new Error('finish');
    confirms = autoAnswerConfirms(true);
    const onLoad = vi.fn();
    render(withView(<CareerPanel currentLayout={makeLayout({ id: 'busy', floors: [makeFloor({ items: [makeItem({ id: 'chair' })] })] })} onLoad={onLoad} />));
    fireEvent.click(screen.getByRole('button', { name: 'Open a copy of “Okafor house”' }));
    await waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));
    const copy = onLoad.mock.calls[0]![0] as RoomLayout;
    expect(copy.id).toBeTruthy();
    expect(copy.id).not.toBe('job');
    // The player edits the copy, deletes the original, then saves the edit under its name.
    const edited: RoomLayout = { ...copy, floors: [makeFloor({ items: [makeItem({ id: 'later-edit' })] })] };
    saveNamedLayout(edited, 'Okafor house (copy)');
    deleteNamedLayout(done.libraryId);
    const key = finishedHouseKey(done.entry);
    expect(resolveFinishedHouses(loadCareer().history).get(key)).toBeNull();
    saveNamedLayout({ ...edited, name: 'Okafor house' }, 'Okafor house');
    expect(resolveFinishedHouses(loadCareer().history).get(key)).toBeNull();
  });
});
