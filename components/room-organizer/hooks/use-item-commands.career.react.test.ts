// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { resetCareerStoreForTests } from '../lib/career/career-store';
import { copyToClipboard } from '../lib/clipboard';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { useItemCommands, type UseItemCommandsOptions } from './use-item-commands';
import type { LayoutActions } from './use-layout-state';
import type { FloorLayout } from '../lib/types';

const mode = vi.hoisted(() => ({ current: 'game' as 'game' | 'home' | null }));
vi.mock('../lib/career/app-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/career/app-mode')>()),
  getAppMode: () => mode.current,
  setAppMode: () => undefined,
  subscribeAppMode: () => () => undefined,
}));

function setup(floor: FloorLayout, selected: readonly string[]) {
  const actions = { duplicateItem: vi.fn(() => 'copy'), addItems: vi.fn() } as unknown as LayoutActions;
  const options: UseItemCommandsOptions = {
    layout: makeLayout({ floors: [floor] }),
    activeFloor: floor,
    activeFloorIndex: 0,
    frontGap: null,
    actions,
    commitHistoryNow: vi.fn(),
    undoHistory: vi.fn(),
    playCue: vi.fn(),
    exploring: false,
    selection: { allSelectedIds: new Set(selected), selectOnly: vi.fn(), setSelectedItemId: vi.fn(), setExtraSelectedIds: vi.fn(), setSelectedWall: vi.fn() },
  };
  const { result } = renderHook(() => useItemCommands(options));
  return { result, actions, options };
}

let notices: Notice[] = [];
beforeEach(() => {
  localStorage.clear();
  resetCareerStoreForTests();
  mode.current = 'game';
  notices = [];
  subscribeNotices((notice) => notices.push(notice));
});

describe('career unlocks on duplicate and paste (#1026)', () => {
  const pool = makeItem({ id: 'p', type: 'pool', name: 'Pool', category: 'outdoor', position: { x: 1, z: 1 } });
  const sofa = makeItem({ id: 's', type: 'sofa', name: 'Sofa', category: 'seating', position: { x: -1, z: 1 } });

  it('refuses to duplicate a locked piece in game mode, saying which level', () => {
    const { result, actions, options } = setup(makeFloor({ items: [pool, sofa] }), ['p', 's']);
    act(() => result.current.duplicateSelected('p'));
    expect(actions.duplicateItem).not.toHaveBeenCalled();
    expect(options.playCue).toHaveBeenCalledWith('refused');
    expect(notices.at(-1)?.message).toBe('Unlocks at architect level 5. Finish commissions to earn reputation.');
  });

  it('refuses to paste a locked piece in game mode', () => {
    const { result, actions } = setup(makeFloor({ items: [] }), []);
    copyToClipboard([pool]);
    let pasted = true;
    act(() => {
      pasted = result.current.pasteFromClipboard();
    });
    expect(pasted).toBe(false);
    expect(actions.addItems).not.toHaveBeenCalled();
  });

  it('duplicates as ever in free build', () => {
    mode.current = 'home';
    const { result, actions } = setup(makeFloor({ items: [pool] }), ['p']);
    act(() => result.current.duplicateSelected('p'));
    expect(actions.duplicateItem).toHaveBeenCalledWith('p');
  });
});
