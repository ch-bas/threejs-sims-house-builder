import { useEffect, useMemo, useRef } from 'react';
import { livingPetOf } from '../lib/pet-life';
import { layoutStore } from './use-layout-store';
import type { PetInputs, PetRuntime } from './pet-runtime';
import type { NpcHandOff } from '../lib/npc-bodies';
import type { NpcBuilding } from '../lib/npc-garden';
import type { Weather } from '../lib/types';
import type { FrameBudget } from '../three/frame-budget';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('../three/three-runtime');

export interface UsePetOptions {
  /** EXPLORE, the 3D view, the scene up and motion allowed: the pet walks only then. */
  enabled: boolean;
  /** The house as it is, the placed pet included. */
  building: NpcBuilding;
  shownFrom: number;
  shownTo: number;
  handOff: NpcHandOff;
  /** The hour, written by a store subscription (`use-scene-life`). */
  clock: { readonly current: number };
  weather: Weather;
  threeModuleRef: React.MutableRefObject<ThreeModule | null>;
  sceneRef: React.MutableRefObject<ThreeNS.Scene | null>;
  addDecorativeStep: FrameBudget['add'];
  invalidate: () => void;
  requestShadowUpdate: () => void;
  /** The pet whose figure shows now (its placed self hidden), or null. */
  setWalkingPetId: (id: string | null) => void;
}

/**
 * The pet that lives in the house (#1123): while `enabled` and a pet is
 * placed (`livingPetOf`), its runtime (`pet-runtime.ts`, with the figure and
 * the nav) is loaded on demand and steps on the frame budget.
 */
export function usePet(options: UsePetOptions): void {
  const { enabled, building, shownFrom, shownTo, handOff, clock, weather, threeModuleRef, sceneRef, addDecorativeStep, invalidate, requestShadowUpdate, setWalkingPetId } = options;
  const pet = useMemo(() => (enabled ? livingPetOf(building.floors) : null), [enabled, building.floors]);
  // A pet moved to another storey (a whole-house load) starts over.
  const petKey = pet ? `${pet.item.id}@${pet.floorIndex}` : null;
  // The last pet's inputs: a runtime on its way out still reads them as it goes.
  const inputsRef = useRef<PetInputs | null>(null);
  if (pet) inputsRef.current = { building, pet, shownFrom, shownTo, handOff, hour: clock.current, weather, sunSite: layoutStore.getState().layout.sunSite ?? null };
  const runtimeRef = useRef<PetRuntime | null>(null);

  useEffect(() => {
    if (!petKey) return undefined;
    let cancelled = false;
    let removeStep: (() => void) | null = null;
    void import('./pet-runtime').then(({ createPetRuntime }) => {
      const THREE = threeModuleRef.current;
      const scene = sceneRef.current;
      if (cancelled || !THREE || !scene || !inputsRef.current) return;
      const read = (): PetInputs => {
        const inputs = inputsRef.current!;
        // The clock and the true sun's site are read live, as the walkers read them.
        inputs.hour = clock.current;
        inputs.sunSite = layoutStore.getState().layout.sunSite ?? null;
        return inputs;
      };
      const id = inputsRef.current.pet.item.id;
      const runtime = createPetRuntime(THREE, scene, read, requestShadowUpdate, Math.random, (walking) => setWalkingPetId(walking ? id : null));
      runtimeRef.current = runtime;
      if (runtime.sync()) invalidate();
      removeStep = addDecorativeStep((delta) => runtime.step(delta));
    });
    return () => {
      cancelled = true;
      removeStep?.();
      runtimeRef.current?.dispose();
      runtimeRef.current = null;
      setWalkingPetId(null);
      invalidate();
    };
  }, [petKey, threeModuleRef, sceneRef, addDecorativeStep, invalidate, requestShadowUpdate, clock, setWalkingPetId]);

  useEffect(() => {
    if (runtimeRef.current?.sync()) invalidate();
  }, [building, shownFrom, shownTo, weather, invalidate]);
}
