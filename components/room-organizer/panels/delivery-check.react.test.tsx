// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { getDeliveryCheck, setDeliveryCheck } from '../hooks/delivery-store';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { DeliveryCheck } from './delivery-check';
import type { FurnitureItem, RoomLayout } from '../lib/types';

const door = (width: number): FurnitureItem => makeItem({ id: 'front', type: 'door', name: 'Door', width, depth: 0.12, height: 2.05, position: { x: 0, z: -4 } });
const wardrobe = makeItem({ id: 'w', type: 'wardrobe', name: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.1, position: { x: 0, z: 2 } });

function renderCheck(layout: RoomLayout, item: FurnitureItem) {
  const store = createEditorViewStore(makeViewSettings());
  const editorValue = { layout, activeFloor: layout.floors[0], activeFloorIndex: 0 } as unknown as RoomEditorContextValue;
  const view = render(
    <EditorViewProvider store={store}>
      <RoomEditorProvider value={editorValue}>
        <DeliveryCheck item={item} />
      </RoomEditorProvider>
    </EditorViewProvider>
  );
  return { store, view };
}

afterEach(() => {
  cleanup();
  setDeliveryCheck(null);
});

describe('Check delivery (#1109)', () => {
  it('says "likely fits", opens the plan and keeps the route for it', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [door(0.9), wardrobe] })] });
    const { store } = renderCheck(layout, wardrobe);
    fireEvent.click(screen.getByRole('button', { name: 'Check delivery' }));
    expect((await screen.findByRole('status')).textContent).toContain('Likely fits');
    expect(store.getState().view.view2D).toBe(true);
    expect(getDeliveryCheck()?.itemId).toBe('w');
  });

  it('names the pinch point: a door narrower than the item every way', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [door(0.6), wardrobe] })] });
    renderCheck(layout, wardrobe);
    fireEvent.click(screen.getByRole('button', { name: 'Check delivery' }));
    expect((await screen.findByRole('status')).textContent).toContain('Check this door: about 0.48 m clear, and the Wardrobe needs at least 0.60 m.');
  });

  it('drops the route when the card closes, and offers nothing for a small item', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [door(0.9), wardrobe] })] });
    const { view } = renderCheck(layout, wardrobe);
    fireEvent.click(screen.getByRole('button', { name: 'Check delivery' }));
    await screen.findByRole('status');
    expect(getDeliveryCheck()).not.toBeNull();
    view.unmount();
    expect(getDeliveryCheck()).toBeNull();
    const stool = makeItem({ id: 's', type: 'bar-stool', width: 0.4, depth: 0.4, height: 0.7 });
    renderCheck(makeLayout({ floors: [makeFloor({ items: [door(0.9), stool] })] }), stool);
    expect(screen.queryByRole('button', { name: 'Check delivery' })).toBeNull();
  });
});
