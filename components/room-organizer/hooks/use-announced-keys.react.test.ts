// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { useAnnouncedKeys, type UseAnnouncedKeysOptions } from './use-announced-keys';
import { layoutStore } from './use-layout-store';
import type { RoomLayout } from '../lib/types';

const spoken = vi.hoisted(() => ({
  announce: vi.fn(),
  settled: [] as Array<{ words: () => string; tag: string | undefined }>,
  cancel: vi.fn(),
  withdraw: vi.fn(),
}));

vi.mock('../lib/announce', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/announce')>();
  return {
    ...real,
    announce: spoken.announce,
    announceSettled: (words: () => string, options: { tag?: string } = {}) => spoken.settled.push({ words, tag: options.tag }),
    cancelSettledAnnouncement: spoken.cancel,
    withdrawAnnouncement: spoken.withdraw,
  };
});

function house(locked = false): RoomLayout {
  return makeLayout({
    floors: [makeFloor({ items: [makeItem({ id: 'a', locked }), makeItem({ id: 'b', position: { x: 2, z: 2 } })] })],
  });
}

function setup(overrides: Partial<UseAnnouncedKeysOptions> = {}) {
  const options: UseAnnouncedKeysOptions = {
    keepOut: [],
    selectedItemId: 'a',
    allSelectedIds: new Set(['a']),
    nudgeItem: vi.fn(),
    rotateItem: vi.fn(() => true),
    rotateItemBy: vi.fn(),
    toggleLock: vi.fn(),
    ...overrides,
  };
  const hook = renderHook((props: UseAnnouncedKeysOptions) => useAnnouncedKeys(props), { initialProps: options });
  return { ...hook, options };
}

describe('useAnnouncedKeys', () => {
  beforeEach(() => {
    layoutStore.setState({ layout: house(), activeFloorIndex: 0 });
    spoken.announce.mockClear();
    spoken.settled.length = 0;
    spoken.cancel.mockClear();
    spoken.withdraw.mockClear();
  });

  it('a nudge moves the item, then says where it stands once the keys settle', () => {
    const { result, options } = setup();
    result.current.moveItem('a', 1, 0);
    expect(options.nudgeItem).toHaveBeenCalledWith('a', 1, 0);
    expect(spoken.settled).toHaveLength(1);
    expect(spoken.settled[0]?.tag).toBe('placement');
    expect(spoken.settled[0]?.words()).not.toBe('');
  });

  it('a refused turn says nothing', () => {
    const { result } = setup({ rotateItem: vi.fn(() => false) });
    result.current.rotateItem('a');
    expect(spoken.settled).toHaveLength(0);
  });

  it('a turn by an angle that changed nothing (a lock) says nothing', () => {
    const { result } = setup();
    result.current.rotateItemBy('a', Math.PI / 4);
    expect(spoken.settled).toHaveLength(0);
  });

  it('a lock says what was locked, only when the house changed', () => {
    const toggleLock = vi.fn(() => layoutStore.setState({ layout: house(true) }));
    const { result } = setup({ toggleLock });
    result.current.toggleLock('a');
    expect(spoken.announce).toHaveBeenCalledTimes(1);
    expect(spoken.announce.mock.calls[0]?.[1]).toEqual({ tag: 'lock' });
    const { result: unchanged } = setup();
    unchanged.current.toggleLock('a');
    expect(spoken.announce).toHaveBeenCalledTimes(1);
  });

  it('a group turn adds held steps up and counts the members', () => {
    const rotateItemBy = vi.fn(() => layoutStore.setState({ layout: house() }));
    const { result } = setup({ allSelectedIds: new Set(['a', 'b']), rotateItemBy });
    result.current.rotateItemBy('a', Math.PI / 4);
    result.current.rotateItemBy('a', Math.PI / 4);
    const last = spoken.settled.at(-1);
    expect(last?.words()).toMatch(/90/);
  });

  it('a line still waiting goes with the selection', () => {
    const { rerender, options } = setup();
    spoken.cancel.mockClear();
    rerender({ ...options });
    expect(spoken.cancel).not.toHaveBeenCalled();
    rerender({ ...options, selectedItemId: 'b' });
    expect(spoken.cancel).toHaveBeenCalledTimes(1);
    expect(spoken.withdraw).toHaveBeenCalled();
  });
});
