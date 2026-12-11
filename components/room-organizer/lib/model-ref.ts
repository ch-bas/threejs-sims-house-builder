/**
 * How a placed piece names its imported 3D model (#1179): the light half of
 * lib/model-import.ts, what the schema, the scene and the GLB export read at
 * once. A ref is `sha256-` and the hex of the GLB bytes' hash
 * (`lib/model-store.ts`); only a piece of My furniture shows one.
 *
 * Pure: no React, no Three.js.
 */

import { CUSTOM_FURNITURE_TYPE } from './custom-furniture';
import type { FurnitureItem, RoomLayout } from './types';

const REF_PATTERN = /^sha256-[0-9a-f]{64}$/;

/** Whether `value` names a model: `sha256-` and the hex of its bytes' hash. */
export function isModelRef(value: unknown): value is string {
  return typeof value === 'string' && REF_PATTERN.test(value);
}

/** The model a placed item shows, or null: only a piece of My furniture names one. */
export function itemModelRef(item: Pick<FurnitureItem, 'type' | 'modelRef'>): string | null {
  return item.type === CUSTOM_FURNITURE_TYPE && isModelRef(item.modelRef) ? item.modelRef : null;
}

/** Every model the house names, each once. */
export function modelRefsOf(layout: Pick<RoomLayout, 'floors'>): string[] {
  const refs = new Set<string>();
  for (const floor of layout.floors) {
    for (const item of floor.items) {
      const ref = itemModelRef(item);
      if (ref) refs.add(ref);
    }
  }
  return [...refs];
}
