// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { useNpcs, type NpcArrival, type UseNpcsOptions } from './use-npcs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const threeModuleRef = { current: THREE as unknown as typeof import('../three/three-runtime') };

function walkersIn(scene: THREE.Scene): THREE.Object3D[] {
  return scene.children.filter((child) => child.userData.type === 'npc');
}

describe('the household moving in (#1030)', () => {
  const house = makeLayout({ width: 6, height: 6, floors: [makeFloor({ id: 'ground' }), makeFloor({ id: 'upper', name: 'Upper' })] });

  function mount(arrival: NpcArrival | null, shownTo = 0) {
    const scene = new THREE.Scene();
    const addDecorativeStep = () => () => {};
    const sceneRef = { current: scene };
    const hook = renderHook((props: Pick<UseNpcsOptions, 'arrival' | 'shownTo'>) =>
      useNpcs({ enabled: true, threeModuleRef, sceneRef, addDecorativeStep, building: house, shownFrom: 0, ...props }),
    { initialProps: { arrival, shownTo } });
    return { scene, ...hook };
  }

  it('are the only walkers, standing by the front door, and come in again on a new key', () => {
    const { scene, rerender } = mount({ key: 1, count: 2, at: { x: 1, z: -3.9 } }, 1);
    const first = walkersIn(scene);
    // Two residents, none on the upper storey shown with it.
    expect(first).toHaveLength(2);
    for (const walker of first) {
      expect(walker.position.z).toBeLessThan(-2);
      expect(Math.abs(walker.position.x - 1)).toBeLessThan(1.2);
    }
    rerender({ arrival: { key: 2, count: 1, at: { x: 0, z: -3.9 } }, shownTo: 1 });
    const second = walkersIn(scene);
    expect(second).toHaveLength(1);
    expect(first.some((walker) => second.includes(walker))).toBe(false);
  });

  it('give way to the usual walkers, on every storey, once the move-in ends (review #4)', () => {
    const { scene, rerender } = mount({ key: 1, count: 2, at: { x: 0, z: -3.9 } }, 1);
    const household = walkersIn(scene);
    expect(household).toHaveLength(2);
    rerender({ arrival: null, shownTo: 1 });
    const after = walkersIn(scene);
    // Three per storey shown, as the player had them; the household is gone.
    expect(after).toHaveLength(6);
    expect(household.some((walker) => after.includes(walker))).toBe(false);
    expect(after.filter((walker) => walker.position.y < 1)).toHaveLength(3);
  });
});
