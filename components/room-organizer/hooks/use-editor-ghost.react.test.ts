// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCatalogItem, makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { subscribeNotices, type Notice } from '../lib/editor-notices';
import { useEditorGhost, type UseEditorGhostOptions } from './use-editor-ghost';
import type { UsePlacementGhostParams } from './use-placement-ghost';

const captured = vi.hoisted(() => ({ params: null as unknown }));

vi.mock('./use-placement-ghost', () => ({
  usePlacementGhost: (params: unknown) => {
    captured.params = params;
    return { confirm: vi.fn(), cancel: vi.fn(), runRoundLot: vi.fn() };
  },
}));

const params = () => captured.params as UsePlacementGhostParams;

function setup(overrides: Partial<UseEditorGhostOptions> = {}) {
  const floor = makeFloor({ items: [makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', position: { x: 0, z: 0 }, width: 2, depth: 1 })] });
  const options: UseEditorGhostOptions = {
    ghost: makeCatalogItem({ type: 'fence', name: 'Fence' }),
    endGhost: vi.fn(),
    enabled: true,
    sceneReady: true,
    view2D: false,
    canvasRef: { current: null },
    canvas2DRef: { current: null },
    worldPositionFromClient: vi.fn(() => null),
    clientToWorld2D: vi.fn(() => null),
    snapCatalogPlacement: vi.fn(),
    threeModuleRef: { current: null },
    sceneRef: { current: null },
    invalidate: vi.fn(),
    layout: makeLayout({ floors: [floor] }),
    activeFloor: floor,
    activeFloorIndex: 0,
    activeFloorY: 0,
    activeStoreyHeight: 3,
    keepOut: [],
    placeDiscrete: vi.fn(() => 'new-1'),
    placeRunDiscrete: vi.fn(() => 'run-1'),
    selectOnly: vi.fn(),
    selectRun: vi.fn(),
    playCue: vi.fn(),
    gameMode: 'build',
    ...overrides,
  };
  const hook = renderHook((props: UseEditorGhostOptions) => useEditorGhost(props), { initialProps: options });
  return { ...hook, options };
}

describe('useEditorGhost', () => {
  const notices: Notice[] = [];
  let unsubscribe = () => {};
  beforeEach(() => {
    notices.length = 0;
    unsubscribe = subscribeNotices((notice) => notices.push(notice));
  });
  afterEach(() => unsubscribe());

  it('passes the scene through and tints a ghost over an item', () => {
    const { options } = setup();
    expect(params().sceneRef).toBe(options.sceneRef);
    expect(params().floorItems).toBe(options.activeFloor.items);
    expect(params().collides(makeItem({ id: 'ghost', position: { x: 0, z: 0 } }))).toBe(true);
    expect(params().collides(makeItem({ id: 'ghost', position: { x: 2.5, z: 2.5 }, width: 0.5, depth: 0.5 }))).toBe(false);
  });

  it('a placed ghost is selected, or nothing is while it stays in hand; a refusal places nothing', () => {
    const { options } = setup();
    expect(params().place(makeCatalogItem(), { x: 1, z: 1 }, 0, false)).toBe(true);
    expect(options.selectOnly).toHaveBeenLastCalledWith('new-1');
    expect(params().place(makeCatalogItem(), { x: 1, z: 1 }, 0, true)).toBe(true);
    expect(options.selectOnly).toHaveBeenLastCalledWith(null);
    const refused = setup({ placeDiscrete: vi.fn(() => '') });
    expect(params().place(makeCatalogItem(), { x: 1, z: 1 }, 0, false)).toBe(false);
    expect(refused.options.selectOnly).not.toHaveBeenCalled();
  });

  it('a laid run is selected whole', () => {
    const { options } = setup();
    const sections = [makeItem({ id: 'f1' }), makeItem({ id: 'f2' })];
    expect(params().run?.place(makeCatalogItem(), sections, false)).toBe(true);
    expect(options.selectRun).toHaveBeenCalledWith(['f1', 'f2']);
  });

  it('a refused run says why, with one refused cue', () => {
    const { options } = setup();
    params().run?.refuse(makeItem({ type: 'sofa', name: 'Sofa' }), false);
    expect(notices.at(-1)?.message).toMatch(/Sofa/);
    expect(options.playCue).toHaveBeenCalledWith('refused');
  });

  it('a mode switch puts the ghost down', () => {
    const { options, rerender } = setup();
    const endGhost = vi.mocked(options.endGhost);
    endGhost.mockClear();
    rerender({ ...options });
    expect(endGhost).not.toHaveBeenCalled();
    rerender({ ...options, gameMode: 'live' });
    expect(endGhost).toHaveBeenCalledTimes(1);
  });
});
