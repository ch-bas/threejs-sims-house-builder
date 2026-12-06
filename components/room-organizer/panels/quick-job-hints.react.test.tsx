// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeItem, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { quickJobCommission, quickJobLayout } from '../lib/career/quick-job';
import { QuickJobHints } from './quick-job-hints';
import type { FurnitureItem, RoomLayout } from '../lib/types';

function withItems(layout: RoomLayout, added: readonly FurnitureItem[]): RoomLayout {
  const floor = layout.floors[0]!;
  return { ...layout, floors: [{ ...floor, items: [...floor.items, ...added] }] };
}

function show(layout: RoomLayout): void {
  const editor = { layout, activeFloor: layout.floors[0], activeFloorIndex: 0, actions: {}, isReady: true } as unknown as RoomEditorContextValue;
  render(
    <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>
      <RoomEditorProvider value={editor}>
        <QuickJobHints />
      </RoomEditorProvider>
    </EditorViewProvider>
  );
}

const SOUTH = Math.PI;

describe('the quick job’s hints follow the wishes (#1137)', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('stays on step 1 when a copy of the studio’s bed is added with no wish met', () => {
    const house = quickJobLayout(quickJobCommission(), 1);
    const bed = house.floors[0]!.items.find((item) => item.id === 'quick-bed')!;
    show(withItems(house, [{ ...bed, id: 'copy-bed', position: { x: 0, z: 0 } }]));
    expect(screen.getByRole('status').textContent).toMatch(/Step 1 of 2/);
  });

  it('moves to step 2 once both wishes have a tick', () => {
    const house = quickJobLayout(quickJobCommission(), 1);
    const west = -house.width / 2;
    const back = house.height / 2;
    const placed = withItems(house, [
      makeItem({ id: 'p-fridge', type: 'fridge', width: 0.7, depth: 0.7, position: { x: west + 0.35, z: back - 0.35 }, rotation: SOUTH }),
      makeItem({ id: 'p-stove', type: 'stove', width: 0.7, depth: 0.65, position: { x: west + 1.05, z: back - 0.325 }, rotation: SOUTH }),
      makeItem({ id: 'p-c1', type: 'counter', width: 1.2, depth: 0.6, position: { x: west + 2.0, z: back - 0.3 }, rotation: SOUTH }),
      makeItem({ id: 'p-c2', type: 'counter', width: 1.2, depth: 0.6, position: { x: west + 3.2, z: back - 0.3 }, rotation: SOUTH }),
      makeItem({ id: 'p-bench', type: 'garden-bench', category: 'outdoor', width: 1.5, depth: 0.5, position: { x: 0, z: back + 2.5 }, rotation: 0 }),
    ]);
    show(placed);
    expect(screen.getByRole('status').textContent).toMatch(/Step 2 of 2/);
  });
});
