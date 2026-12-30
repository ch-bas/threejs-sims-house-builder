// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { RoofPanel } from './roof-panel';

afterEach(cleanup);

it('names each Remove button for the dormer it removes', () => {
  const layout = makeLayout({
    roof: {
      style: 'gable',
      dormers: [
        { id: 'rear', side: 'south', width: 1.2 },
        { id: 'front', side: 'north', width: 1.2 },
      ],
    },
  });
  const removeDormer = vi.fn();
  const editor = { layout, actions: { removeDormer } } as unknown as RoomEditorContextValue;
  render(
    <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>
      <RoomEditorProvider value={editor}>
        <RoofPanel />
      </RoomEditorProvider>
    </EditorViewProvider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Remove Dormer 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remove Dormer 2' }));
  expect(removeDormer.mock.calls).toEqual([['rear'], ['front']]);
});
