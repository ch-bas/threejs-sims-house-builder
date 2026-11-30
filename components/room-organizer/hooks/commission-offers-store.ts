import { useSyncExternalStore } from 'react';

/**
 * Whether the commission offers (#1022) are open, and for which level and
 * seed: a module store, so the career panel, the start chooser or the
 * house menu can open them without a prop chain. The orchestrator mounts
 * the one `CommissionOffersHost`.
 */
export interface OffersRequest {
  /** Reputation level the offers are for; the career's when absent. */
  readonly level?: number;
  /** Varies the three clients; the host picks one from the career when absent. */
  readonly seed?: number;
}

let open: OffersRequest | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openCommissionOffers(request: OffersRequest = {}): void {
  open = request;
  emit();
}

export function closeCommissionOffers(): void {
  if (open === null) return;
  open = null;
  emit();
}

export function commissionOffersRequest(): OffersRequest | null {
  return open;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCommissionOffers(): OffersRequest | null {
  return useSyncExternalStore(subscribe, commissionOffersRequest, () => null);
}
