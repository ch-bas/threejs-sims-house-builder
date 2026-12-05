// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { useEditorHistory } from './use-editor-history';
import type { RoomLayout } from '../lib/types';

const spies = vi.hoisted(() => ({ marked: vi.fn(), announce: vi.fn() }));

vi.mock('./use-achievements', () => ({ markLayoutLoaded: spies.marked }));
vi.mock('../lib/announce', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/announce')>()),
  announce: spies.announce,
}));

describe('useEditorHistory', () => {
  it('an undo restores the house through restoreLayout, earns nothing, and is read out', () => {
    const restoreLayout = vi.fn();
    const first = makeLayout({ name: 'Before' });
    const second = makeLayout({ name: 'After' });
    const { result, rerender } = renderHook((props: { layout: RoomLayout }) => useEditorHistory(props.layout, { restoreLayout }), {
      initialProps: { layout: first },
    });
    act(() => result.current.commitNow());
    rerender({ layout: second });
    act(() => result.current.commitNow());
    act(() => result.current.undo());
    expect(restoreLayout).toHaveBeenCalledWith(first);
    expect(spies.marked).toHaveBeenCalledTimes(1);
    expect(spies.announce).toHaveBeenCalledWith(expect.any(String), { tag: 'history', always: true });
  });
});
