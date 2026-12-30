// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeFloor, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { FloorPill } from './floor-pill';

afterEach(cleanup);

describe('FloorPill held keys (#1336)', () => {
  it('ignores a held Enter or Space on Add floor but not the first press', () => {
    const floor = makeFloor();
    const editor = {
      layout: makeLayout({ floors: [floor] }),
      activeFloor: floor,
      activeFloorIndex: 0,
      actions: { addFloor: vi.fn() },
      isReady: true,
    } as unknown as RoomEditorContextValue;
    render(
      <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>
        <RoomEditorProvider value={editor}>
          <FloorPill />
        </RoomEditorProvider>
      </EditorViewProvider>
    );
    const button = screen.getByRole('button', { name: 'Add floor' });
    for (const key of ['Enter', ' ']) {
      expect(fireEvent.keyDown(button, { key, repeat: true })).toBe(false);
      expect(fireEvent.keyDown(button, { key })).toBe(true);
    }
  });
});
