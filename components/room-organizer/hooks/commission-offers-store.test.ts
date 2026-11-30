import { describe, expect, it, vi } from 'vitest';
import { closeCommissionOffers, commissionOffersRequest, notifyBriefStarted, openCommissionOffers, subscribeBriefStarted } from './commission-offers-store';

describe('commission offers store (#1022)', () => {
  it('opens with a request and closes', () => {
    openCommissionOffers({ level: 2, seed: 9 });
    expect(commissionOffersRequest()).toEqual({ level: 2, seed: 9 });
    closeCommissionOffers();
    expect(commissionOffersRequest()).toBeNull();
  });

  it('tells its listeners a brief started, until they leave', () => {
    const listener = vi.fn();
    const leave = subscribeBriefStarted(listener);
    notifyBriefStarted();
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    notifyBriefStarted();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
