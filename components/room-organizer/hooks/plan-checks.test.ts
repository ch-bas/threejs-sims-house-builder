import { beforeEach, describe, expect, it } from 'vitest';
import { INITIAL_LAYOUT } from './layout-reducer';
import { frameCheck, getPlanChecks, setAccessCheck, setKitchenTriangle } from './plan-checks';
import { markLayoutLoaded } from './use-achievements';
import { layoutStore } from './use-layout-store';

const flush = (): Promise<void> => new Promise((resolve) => queueMicrotask(resolve));

describe('plan checks view state (#1107, #1108)', () => {
  beforeEach(() => {
    layoutStore.setState({ layout: INITIAL_LAYOUT, activeFloorIndex: 0 });
    frameCheck(null, { at: { x: 0, z: 0 }, size: 1 });
  });

  it('keeps a marked finding through an edit on the same storey', async () => {
    frameCheck('door:a', { at: { x: 0, z: 0 }, size: 2 });
    layoutStore.getState().actions.setName('Edited');
    await flush();
    expect(getPlanChecks().focus).toBe('door:a');
  });

  it('drops it on another storey', () => {
    layoutStore.getState().actions.addFloor();
    frameCheck('door:a', { at: { x: 0, z: 0 }, size: 2 });
    layoutStore.getState().actions.setActiveFloorIndex(0);
    expect(getPlanChecks().focus).toBeNull();
  });

  it('drops it when a house is loaded, even the same one again', async () => {
    frameCheck('door:a', { at: { x: 0, z: 0 }, size: 2 });
    const { layout } = layoutStore.getState();
    layoutStore.getState().actions.applyLayout({ ...layout });
    markLayoutLoaded();
    await flush();
    expect(getPlanChecks().focus).toBeNull();
  });

  it('switches the triangle, and drops the mark with the access check', () => {
    setKitchenTriangle(false);
    expect(getPlanChecks().triangle).toBe(false);
    setKitchenTriangle(true);
    frameCheck('door:a', { at: { x: 0, z: 0 }, size: 2 });
    setAccessCheck(false);
    expect(getPlanChecks().focus).toBeNull();
  });
});
