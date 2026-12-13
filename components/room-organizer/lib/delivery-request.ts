/**
 * #1207: the delivery's request, apart from its route (lib/delivery-visit,
 * loaded on demand with the career's front door): a run of garden pieces
 * bought (hooks/use-item-placement) sends for it; the scene's
 * hooks/use-delivery-visit listens. A run this long or longer sends for it.
 */

import { createChannel } from './editor-notices';

/** The least pieces of a run that send for the delivery. */
export const DELIVERY_RUN = 3;

/** Whether a run bought of `count` pieces sends for the delivery. */
export function runSendsDelivery(count: number): boolean {
  return count >= DELIVERY_RUN;
}

const requests = createChannel<void>();

/** A run was bought: the delivery comes, if the scene draws it. */
export function requestDelivery(): void {
  requests.emit();
}

/** The scene's listener for `requestDelivery`. Returns the unsubscribe. */
export function subscribeDeliveries(listener: () => void): () => void {
  return requests.subscribe(listener);
}
