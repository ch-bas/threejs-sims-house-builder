import { describe, expect, it } from 'vitest';
import { makeCatalogItem, makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { layoutReducer, type LayoutState } from './layout-reducer';
import type { FurnitureItem } from '../lib/types';

const table = makeItem({ id: 'table', type: 'table', name: 'Table', width: 1.5, depth: 0.8, height: 0.75, position: { x: 0, z: 0 } });
const vase = makeItem({ id: 'vase', type: 'vase', name: 'Vase', width: 0.25, depth: 0.25, height: 0.5, position: { x: 0.3, z: 0 }, restsOn: 'table', locked: true });
const shelf = makeItem({ id: 'shelf', type: 'bookshelf', name: 'Bookshelf', width: 1, depth: 0.3, height: 2, position: { x: 3, z: 0 } });

function stateWith(items: FurnitureItem[]): LayoutState {
  return { layout: makeLayout({ floors: [makeFloor({ items })] }), activeFloorIndex: 0 };
}
const items = (state: LayoutState) => state.layout.floors[0]!.items;
const byId = (state: LayoutState, id: string) => items(state).find((item) => item.id === id)!;

describe('layout reducer: free stacking (#1115)', () => {
  it('a moved parent carries its locked child in the same step', () => {
    const next = layoutReducer(stateWith([table, vase]), { type: 'moveItem', id: 'table', x: 1, z: 1 });
    expect(byId(next, 'vase').position).toEqual({ x: 1.3, z: 1 });
    expect(byId(next, 'vase').restsOn).toBe('table');
  });

  it('a turned parent turns its child about its centre', () => {
    const next = layoutReducer(stateWith([table, vase]), { type: 'rotateItem', id: 'table' });
    expect(byId(next, 'vase').position!.x).toBeCloseTo(0);
    expect(byId(next, 'vase').position!.z).toBeCloseTo(-0.3);
  });

  it('a removed or sold parent drops its children to the floor where they are', () => {
    for (const action of [{ type: 'removeItem', id: 'table' } as const, { type: 'sellItems', ids: ['table'] } as const]) {
      const next = layoutReducer(stateWith([table, vase]), action);
      expect(items(next)).toHaveLength(1);
      expect(byId(next, 'vase').restsOn).toBeUndefined();
      expect(byId(next, 'vase').position).toEqual(vase.position);
    }
  });

  it("a drop names the surface and shelf, or the floor; a surface the item isn't over is refused", () => {
    const books = makeItem({ id: 'books', type: 'books', name: 'Books', width: 0.3, depth: 0.2, height: 0.25, position: { x: -3, z: 0 } });
    const start = stateWith([shelf, books]);
    const shelved = layoutReducer(start, { type: 'bulkSetPositions', positions: new Map([['books', { x: 3, z: 0 }]]), rests: new Map([['books', { on: 'shelf', level: 1 }]]) });
    expect(byId(shelved, 'books')).toMatchObject({ restsOn: 'shelf', restLevel: 1 });
    const floored = layoutReducer(shelved, { type: 'bulkSetPositions', positions: new Map([['books', { x: 3.1, z: 0 }]]), rests: new Map([['books', null]]) });
    expect(byId(floored, 'books').restsOn).toBeUndefined();
    const wrong = layoutReducer(start, { type: 'bulkSetPositions', positions: new Map([['books', { x: -2, z: 0 }]]), rests: new Map([['books', { on: 'shelf', level: 1 }]]) });
    expect(byId(wrong, 'books').restsOn).toBeUndefined();
  });

  it('a catalogue add over a table stands on it', () => {
    const next = layoutReducer(stateWith([table]), { type: 'addCatalogItem', id: 'v2', catalogItem: makeCatalogItem({ type: 'vase', name: 'Vase', width: 0.25, depth: 0.25, height: 0.5, category: 'decor' }), position: { x: 0.2, z: 0.1 } });
    expect(byId(next, 'v2').restsOn).toBe('table');
  });

  it('Put on the floor works while locked (only the height changes); a new surface does not, and a no-op keeps the state', () => {
    const state = stateWith([table, vase]);
    const down = layoutReducer(state, { type: 'setRest', id: 'vase', rest: null });
    expect(byId(down, 'vase').restsOn).toBeUndefined();
    expect(byId(down, 'vase').position).toEqual(vase.position);
    expect(layoutReducer(down, { type: 'setRest', id: 'vase', rest: null })).toBe(down);
    expect(layoutReducer(down, { type: 'setRest', id: 'vase', rest: { on: 'table', level: 0 } })).toBe(down);
    const { restsOn: _on, ...loose } = vase;
    const floor = stateWith([table, { ...loose, locked: false, position: { x: 5, z: 5 } }]);
    expect(layoutReducer(floor, { type: 'setRest', id: 'vase', rest: { on: 'table', level: 0 } })).toBe(floor);
  });

  it("a drop under the storey's ceiling only: a rest the item has no headroom for is refused", () => {
    const low = { layout: makeLayout({ floors: [makeFloor({ items: [shelf, makeItem({ id: 'v', type: 'vase', width: 0.25, depth: 0.25, height: 0.5, position: { x: -3, z: 0 } })], height: 2 })] }), activeFloorIndex: 0 };
    const next = layoutReducer(low, { type: 'bulkSetPositions', positions: new Map([['v', { x: 3, z: 0 }]]), rests: new Map([['v', { on: 'shelf', level: 3 }]]) });
    expect(byId(next, 'v').restsOn).toBeUndefined();
  });

  it('a table arranged away carries the vase left where it was (Arrange anchors riders)', () => {
    const { locked: _locked, ...free } = vase;
    const next = layoutReducer(stateWith([table, free]), { type: 'replaceItems', items: [{ ...table, position: { x: 2, z: 1 } }, free] });
    expect(byId(next, 'vase')).toMatchObject({ restsOn: 'table', position: { x: 2.3, z: 1 } });
  });

  it('the Office lamp (1.5 m) added with its desk stays on the floor', () => {
    const desk = makeItem({ id: 'desk', type: 'desk', width: 1.2, depth: 0.6, height: 0.75, position: { x: 0, z: -0.3 } });
    const lamp = makeItem({ id: 'lamp', type: 'lamp', width: 0.3, depth: 0.3, height: 1.5, position: { x: 0.4, z: -0.3 } });
    const next = layoutReducer(stateWith([]), { type: 'addItems', items: [desk, lamp] });
    expect(byId(next, 'lamp').restsOn).toBeUndefined();
  });

  it('a duplicated storey keeps its vases on the copied tables', () => {
    const next = layoutReducer(stateWith([table, vase]), { type: 'duplicateFloor', sourceIndex: 0, newId: 'f2', idSuffix: 'x' });
    const copy = next.layout.floors[1]!.items;
    const copiedVase = copy.find((item) => item.type === 'vase')!;
    expect(copiedVase.restsOn).toBe(copy.find((item) => item.type === 'table')!.id);
  });
});
