// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { pieceToCatalogItem } from './custom-furniture';
import { listMyFurniture, parseMyPiece, saveMyPiece } from './my-furniture';
import { parseStoredLayout } from './schema';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';
import type { CustomPieceSpec } from './custom-furniture';
import type { FurnitureItem } from './types';

const REF = `sha256-${'a'.repeat(64)}`;

const piece = (fields: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id: 'model', type: 'custom-box', name: 'Sofa', category: 'seating', customShape: 'box', position: { x: 1, z: 1 }, ...fields });

function loaded(item: FurnitureItem): FurnitureItem | undefined {
  const layout = makeLayout({ floors: [makeFloor({ items: [item] })] });
  return parseStoredLayout(JSON.parse(JSON.stringify(layout)))?.floors[0]?.items[0];
}

beforeEach(() => {
  localStorage.clear();
  resetTourPhaseForTests();
  setTourPhase('none');
});

afterEach(() => {
  resetTourPhaseForTests();
});

describe('a placed piece’s model ref (#1179)', () => {
  it('survives a save and a load unchanged, and a clean house is the same object', () => {
    const item = piece({ modelRef: REF });
    expect(loaded(item)).toEqual(item);
    const layout = makeLayout({ floors: [makeFloor({ items: [item] })] });
    expect(parseStoredLayout(layout)).toBe(layout);
  });

  it('drops a ref that is not one, or one on anything but a piece, never the item', () => {
    const bad = loaded(piece({ modelRef: 'https://example.com/sofa.glb' }));
    expect(bad).toBeDefined();
    expect(bad && 'modelRef' in bad).toBe(false);
    const sofa = loaded(piece({ type: 'sofa', customShape: undefined as never, modelRef: REF }));
    expect(sofa && 'modelRef' in sofa).toBe(false);
  });

  it('refuses an item whose ref is not a string as corrupt data', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [piece({ modelRef: 42 as unknown as string })] })] });
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(layout)));
    expect(parsed?.floors[0]?.items.some((item) => item.id === 'model') ?? false).toBe(false);
  });
});

describe('a piece of My furniture with a model (#1179)', () => {
  const spec: CustomPieceSpec = { name: 'My sofa', shape: 'box', width: 2, depth: 0.9, height: 0.8, color: '#a1887f', category: 'seating', price: 0, modelRef: REF };

  it('is saved and listed with its ref, and placed with it', () => {
    const saved = saveMyPiece(spec, { idTag: 't' });
    expect(saved?.modelRef).toBe(REF);
    expect(listMyFurniture()[0]?.modelRef).toBe(REF);
    expect(pieceToCatalogItem(saved!).modelRef).toBe(REF);
    expect(pieceToCatalogItem({ ...spec, modelRef: undefined as never }).modelRef).toBeUndefined();
  });

  it('keeps the piece but drops a bad ref, or a ref on another shape', () => {
    const stored = { ...spec, id: 'piece-1', savedAt: 1 };
    expect(parseMyPiece({ ...stored, modelRef: 'nope' })).not.toHaveProperty('modelRef');
    expect(parseMyPiece({ ...stored, shape: 'cylinder' })).not.toHaveProperty('modelRef');
    expect(parseMyPiece(stored)?.modelRef).toBe(REF);
  });
});
