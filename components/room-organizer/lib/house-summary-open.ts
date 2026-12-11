/**
 * Whether the house summary dialog is open (#1182): the house menu's entry
 * opens it, its host shows it. A store of its own, so the menu can close
 * behind the dialog without taking it along.
 *
 * Pure: no React, no DOM.
 */

let open = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const listener of listeners) listener();
}

export function openHouseSummary(): void {
  set(true);
}

export function closeHouseSummary(): void {
  set(false);
}

export function isHouseSummaryOpen(): boolean {
  return open;
}

/** Follow it; returns the unsubscribe. */
export function subscribeHouseSummary(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
