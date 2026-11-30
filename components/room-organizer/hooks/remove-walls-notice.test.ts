import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { removeWallsWithNotice } from './use-item-commands';
import { layoutStore } from './use-layout-store';

// Taking a wall down through the shared helper (#740): its own undo step, one
// notice and one `remove` cue when doors or windows went with it, none when not.

const door = makeItem({ id: 'd', type: 'door', name: 'Door', width: 0.9, depth: 0.1, position: { x: 0, z: 0 }, rotation: 0 });

function seed(items = [door]): void {
  const layout = makeLayout({ width: 10, height: 8, floors: [makeFloor({ interiorWalls: [{ id: 'p', x1: -2, z1: 0, x2: 2, z2: 0 }], items })] });
  layoutStore.setState({ layout, activeFloorIndex: 0 });
}

describe('removeWallsWithNotice', () => {
  const seen: Notice[] = [];
  const stop = subscribeNotices((notice) => seen.push(notice));
  afterEach(() => {
    seen.length = 0;
  });

  it('plays the remove cue once and offers Undo when a door went with the wall', () => {
    seed();
    const history = { commitNow: vi.fn(), undo: vi.fn() };
    const playCue = vi.fn();
    removeWallsWithNotice(() => layoutStore.getState().actions.removeInteriorWall('p'), history, 'one', playCue);
    expect(history.commitNow).toHaveBeenCalledTimes(1);
    expect(layoutStore.getState().layout.floors[0]!.items).toEqual([]);
    expect(playCue.mock.calls).toEqual([['remove']]);
    expect(seen.at(-1)?.message).toBe('Removed the wall and its Door');
  });

  it('is quiet when the wall held nothing', () => {
    seed([]);
    const playCue = vi.fn();
    removeWallsWithNotice(() => layoutStore.getState().actions.removeInteriorWall('p'), { commitNow: vi.fn(), undo: vi.fn() }, 'one', playCue);
    expect(layoutStore.getState().layout.floors[0]!.interiorWalls).toEqual([]);
    expect(playCue).not.toHaveBeenCalled();
    expect(seen).toEqual([]);
    stop();
  });
});
