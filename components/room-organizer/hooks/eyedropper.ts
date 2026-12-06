import { useSyncExternalStore } from 'react';
import { announce } from '../lib/announce';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { t } from '../lib/i18n';

/**
 * The colour eyedropper (#1116): the pipette in a colour picker arms it, and
 * the next press on the house, in 3D or on the plan, takes that surface's
 * colour. View state only, one editor at a time like the garden tool
 * (`ground-draw.ts`): the arming picker owns it and lets go when it unmounts.
 *
 * The presses are taken by the editor's `EyedropperLayer`. Until one is
 * mounted, or while the editor can't take a colour (EXPLORE, photo mode, the
 * walkthrough), arming does nothing and the pipette isn't offered.
 */
type Taker = (colour: string) => void;

let armed: { token: number; take: Taker } | null = null;
let nextToken = 1;
let layers = 0;
let blocked = false;
const listeners = new Set<() => void>();

function emit(): void {
  if (typeof document !== 'undefined') {
    if (armed) document.documentElement.dataset.eyedropper = '';
    else delete document.documentElement.dataset.eyedropper;
  }
  for (const listener of listeners) listener();
}

/** Whether a colour can be taken now: a layer listens and nothing blocks it. */
export function eyedropperAvailable(): boolean {
  return layers > 0 && !blocked;
}

/** The editor's layer is listening for presses; returns the call that stops it. */
export function registerEyedropperLayer(): () => void {
  layers += 1;
  emit();
  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    layers -= 1;
    if (layers === 0) armed = null;
    emit();
  };
}

/** EXPLORE, photo mode and the walkthrough take no colour: the pipette goes down and stays out. */
export function setEyedropperBlocked(next: boolean): void {
  if (blocked === next) return;
  blocked = next;
  if (next) armed = null;
  emit();
}

/**
 * Arm the pipette: `take` gets the colour of the next surface pressed.
 * Returns the owner's token, or null when no colour can be taken now.
 */
export function armEyedropper(take: Taker): number | null {
  if (!eyedropperAvailable()) return null;
  const token = nextToken++;
  armed = { token, take };
  emit();
  const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(COARSE_POINTER_QUERY).matches;
  announce(t(touch ? 'catalogueThree.pickingColourTouch' : 'catalogueThree.pickingColour'), { tag: 'eyedropper' });
  return token;
}

/** Put the pipette down; with a token, only if that owner still holds it. */
export function disarmEyedropper(token?: number): void {
  if (!armed || (token !== undefined && armed.token !== token)) return;
  armed = null;
  emit();
}

/** The token of the pipette's owner, or null. */
export function eyedropperOwner(): number | null {
  return armed?.token ?? null;
}

/** The layer's hand-over: the owner gets the colour, and the pipette goes down. */
export function takeEyedropperColour(colour: string): void {
  const take = armed?.take;
  armed = null;
  emit();
  take?.(colour);
  announce(t('catalogueThree.colourTaken', { colour }), { tag: 'eyedropper' });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The token of whoever holds the pipette, re-rendering when it changes. */
export function useEyedropperOwner(): number | null {
  return useSyncExternalStore(subscribe, eyedropperOwner, () => null);
}

/** Whether to offer the pipette at all. */
export function useEyedropperAvailable(): boolean {
  return useSyncExternalStore(subscribe, eyedropperAvailable, () => false);
}

/** Tests: no layer, nothing armed, nothing blocked. */
export function resetEyedropperForTests(): void {
  armed = null;
  layers = 0;
  blocked = false;
  emit();
}
