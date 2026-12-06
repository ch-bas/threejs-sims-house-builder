/**
 * The delivery check on show (#1109): which item was checked, against which
 * house, and what was found. Session state in a module store, never saved:
 * the item card writes it, the on-screen plan reads its overlay at paint
 * time, and a change asks every plan on screen to repaint. It belongs to the
 * house, not to the card: it outlives the card (so each storey shows its own
 * part of the route) and goes the moment the house changes, an edit, an
 * undo or a whole-house load alike.
 */

import { useSyncExternalStore } from 'react';
import { requestFloorPlanRepaint } from '../canvas-2d/render';
import { layoutStore } from './use-layout-store';
import type { DeliveryOverlay } from '../canvas-2d/delivery-overlay';
import type { DeliveryResult } from '../lib/delivery-route';
import type { RoomLayout } from '../lib/types';

export interface DeliveryCheckState {
  itemId: string;
  /** The house it was checked against: any edit makes it stale. */
  layout: RoomLayout;
  result: DeliveryResult;
}

let current: DeliveryCheckState | null = null;
const listeners = new Set<() => void>();

export function setDeliveryCheck(next: DeliveryCheckState | null): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
  requestFloorPlanRepaint();
}

// Any new house object makes the check stale; switching storey keeps the house.
layoutStore.subscribe((state, previous) => {
  if (current && state.layout !== previous.layout && state.layout !== current.layout) setDeliveryCheck(null);
});

export function getDeliveryCheck(): DeliveryCheckState | null {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDeliveryCheck(): DeliveryCheckState | null {
  return useSyncExternalStore(subscribe, getDeliveryCheck, () => null);
}

/** What the on-screen plan draws: the route and its spots, or nothing. */
export function deliveryOverlay(): DeliveryOverlay | null {
  const result = current?.result;
  if (!result || (result.status !== 'fits' && result.status !== 'pinch')) return null;
  return { legs: result.legs, tight: result.tight, pinch: result.status === 'pinch' ? result.pinch : null };
}
