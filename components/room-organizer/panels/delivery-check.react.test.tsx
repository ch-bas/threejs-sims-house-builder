// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { getDeliveryCheck, setDeliveryCheck } from '../hooks/delivery-store';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { layoutStore } from '../hooks/use-layout-store';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { DeliveryCheck } from './delivery-check';
import type { FurnitureItem, RoomLayout } from '../lib/types';

const door = (width: number): FurnitureItem => makeItem({ id: 'front', type: 'door', name: 'Door', width, depth: 0.12, height: 2.05, position: { x: 0, z: -4 } });
const wardrobe = makeItem({ id: 'w', type: 'wardrobe', name: 'Wardrobe', width: 1.4, depth: 0.6, height: 2.1, position: { x: 0, z: 2 } });

function renderCheck(layout: RoomLayout, item: FurnitureItem, activeFloorIndex = 0) {
  const store = createEditorViewStore(makeViewSettings());
  const setActiveFloorIndex = vi.fn();
  const editorValue = {
    layout,
    activeFloor: layout.floors[activeFloorIndex],
    activeFloorIndex,
    actions: { setActiveFloorIndex },
  } as unknown as RoomEditorContextValue;
  const view = render(
    <EditorViewProvider store={store}>
      <RoomEditorProvider value={editorValue}>
        <DeliveryCheck item={item} />
      </RoomEditorProvider>
    </EditorViewProvider>
  );
  return { store, view, setActiveFloorIndex };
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
    expect((await screen.findByRole('status')).textContent).toContain('Check this door: about 0.48 m clear, and the Wardrobe needs at least 0.62 m.');
  });

  it('keeps the route when the card closes, drops it when the house changes, and offers nothing for a small item', async () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [door(0.9), wardrobe] })] });
    const { view } = renderCheck(layout, wardrobe);
    fireEvent.click(screen.getByRole('button', { name: 'Check delivery' }));
    await screen.findByRole('status');
    expect(getDeliveryCheck()).not.toBeNull();
    view.unmount();
    // The route belongs to the house: another storey or a closed card still shows it.
    expect(getDeliveryCheck()?.itemId).toBe('w');
    layoutStore.getState().actions.setName('Another house');
    expect(getDeliveryCheck()).toBeNull();
    const stool = makeItem({ id: 's', type: 'bar-stool', width: 0.4, depth: 0.4, height: 0.7 });
    renderCheck(makeLayout({ floors: [makeFloor({ items: [door(0.9), stool] })] }), stool);
    expect(screen.queryByRole('button', { name: 'Check delivery' })).toBeNull();
  });

  it('offers to show the storey the pinch is on', async () => {
    const stairs = makeItem({ id: 'stairs', type: 'stairs', width: 1, depth: 3.5, height: 3, position: { x: 3, z: 0 } });
    const bed = makeItem({ id: 'bed', type: 'bed', name: 'Bed', width: 1.6, depth: 2.1, height: 0.5, position: { x: -2, z: 1 } });
    const layout = makeLayout({
      width: 8,
      height: 8,
      floors: [makeFloor({ name: 'Ground Floor', items: [door(0.6), stairs] }), makeFloor({ id: 'upper', name: 'First Floor', items: [bed] })],
    });
    const { setActiveFloorIndex } = renderCheck(layout, bed, 1);
    fireEvent.click(screen.getByRole('button', { name: 'Check delivery' }));
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: /^Show on the / }));
    expect(setActiveFloorIndex).toHaveBeenCalledWith(0);
  });
});
