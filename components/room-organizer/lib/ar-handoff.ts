/**
 * The AR hand-off (#1177): a desktop can't start AR, so it shows a QR code
 * of the house's share link with `?ar` added. The phone that scans it opens
 * the shared house with its AR button in the tour bar, ready to start.
 *
 * The flag is a query parameter, not part of the `#layout=` hash: the share
 * decoder and older builds never see it, and the tour drops the hash, not
 * the query.
 */

export const AR_PARAM = 'ar';

/** The share link that opens the house on a phone with AR ready. */
export function arHandoffUrl(shareUrl: string): string {
  const hashAt = shareUrl.indexOf('#');
  const base = hashAt < 0 ? shareUrl : shareUrl.slice(0, hashAt);
  const hash = hashAt < 0 ? '' : shareUrl.slice(hashAt);
  if (new URLSearchParams(base.split('?')[1] ?? '').has(AR_PARAM)) return shareUrl;
  return `${base}${base.includes('?') ? '&' : '?'}${AR_PARAM}${hash}`;
}

/** Whether a page's query (`location.search`) asks for the AR hand-off. */
export function arRequested(search: string): boolean {
  return new URLSearchParams(search).has(AR_PARAM);
}

/** The query without the flag, `?` included when anything is left; '' when nothing is. */
export function withoutArParam(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(AR_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

/** What the phone end of the hand-off offers; null in an answer is a check still out. */
export type TourArChoice = 'quick-look' | 'webxr' | 'none' | 'pending';

/** Quick Look first (iPhone, iPad), then WebXR; "none" only once both have said no. */
export function tourArChoice(quickLook: boolean | null, webXr: boolean | null): TourArChoice {
  if (quickLook === true) return 'quick-look';
  if (webXr === true) return 'webxr';
  if (quickLook === null || webXr === null) return 'pending';
  return 'none';
}

/** The desktop's "AR on your phone": only once AR is known not to start here (no flash while a probe is out). */
export function handoffButtonShown(quickLook: boolean, webXr: boolean | null): boolean {
  return !quickLook && webXr === false;
}

let requested: boolean | null = null;

/**
 * Read once per page: did it open from an AR hand-off code? The flag is
 * taken out of the address bar at once, so a reload or a copied address
 * doesn't carry it on.
 */
export function takeArRequest(): boolean {
  if (requested !== null) return requested;
  if (typeof window === 'undefined') return false;
  const { search, pathname, hash } = window.location;
  requested = arRequested(search);
  if (requested) {
    try {
      window.history.replaceState(window.history.state, '', pathname + withoutArParam(search) + hash);
    } catch {
      // A sandboxed page may refuse: the flag just stays in the address.
    }
  }
  return requested;
}

/** Tests only: forget the page's answer. */
export function resetArRequestForTests(): void {
  requested = null;
}
