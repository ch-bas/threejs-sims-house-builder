/**
 * An anonymous visit count with GoatCounter (#1037), sent by this module
 * rather than GoatCounter's count.js, so no third-party script loads. One
 * page view per page load and each of a few actions at most once per
 * visit, to `https://<code>.goatcounter.com/count` with the parameters
 * count.js sends (p, t, r, s, e, rnd). No cookies, no stored id, and never
 * the URL, its query or its hash: a share link's hash is the whole house,
 * so a share-link visit counts as the fixed path `/tour`.
 *
 * Nothing is sent when the build has no site code (NEXT_PUBLIC_GOATCOUNTER
 * unset: the kill switch), off the host the build targets (local
 * development), in an automated browser (navigator.webdriver, which covers
 * the CI smoke test), under Do Not Track or Global Privacy Control, or after
 * the player turned "Anonymous usage count" off on this device. The guards
 * are read on every send, so turning it off stops counting at once. A
 * failed send is dropped: no retry, no console line.
 */

import { safeGetItem, safeSetItem } from './safe-storage';
import { isShareHash } from './share';
import { isTourSession } from './tour-session';

/** The actions counted, each at most once per visit, by these fixed names. */
export const VISIT_COUNT_EVENTS = ['explore', 'photo', 'ar-view', 'usdz', 'backup', 'share-link', 'template'] as const;
export type VisitCountEvent = (typeof VISIT_COUNT_EVENTS)[number];

/** The page paths a visit counts as: the editor, or a share link's tour. */
export type VisitPath = '/' | '/tour';

/** The per-device switch: absent or 'on' counts, 'off' doesn't. */
export const USAGE_COUNT_STORAGE_KEY = 'standalone-room-organizer-usage-count';

/** A GoatCounter site code: one DNS label. */
const SITE_CODE_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** The site code this build counts for, or null when it has none (or a malformed one). */
export function siteCode(raw: string | undefined): string | null {
  const code = raw?.trim().toLowerCase() ?? '';
  return SITE_CODE_RE.test(code) ? code : null;
}

/** The count endpoint for a site code. */
export function countEndpoint(code: string): string {
  return `https://${code}.goatcounter.com/count`;
}

/** One hit: a page view, or an event (`event: true`, its name as the path). */
export interface CountHit {
  path: string;
  title: string;
  /** Another site's origin and path, or omitted. */
  referrer?: string;
  /** Screen width in CSS pixels, as count.js sends it. */
  screen?: number;
  event?: boolean;
  /** Cache buster, as count.js adds it. */
  rnd: string;
}

/** The count URL for one hit; empty and false values are left out, like count.js does. */
export function countUrl(code: string, hit: CountHit): string {
  const params = new URLSearchParams();
  params.set('p', hit.path);
  if (hit.referrer) params.set('r', hit.referrer);
  if (hit.title) params.set('t', hit.title);
  if (hit.event) params.set('e', 'true');
  if (hit.screen !== undefined && Number.isFinite(hit.screen) && hit.screen > 0) params.set('s', String(Math.round(hit.screen)));
  params.set('rnd', hit.rnd);
  return `${countEndpoint(code)}?${params.toString()}`;
}

/** The path a page load counts as, from its hash: never the hash itself. */
export function visitPath(hash: string): VisitPath {
  return isShareHash(hash) ? '/tour' : '/';
}

/**
 * The referrer as counted: origin and path only (no query, no hash), and
 * only when it is another site. Undefined otherwise.
 */
export function countedReferrer(referrer: string, pageOrigin: string): string | undefined {
  if (!referrer) return undefined;
  let url: URL;
  try {
    url = new URL(referrer);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  if (url.origin === pageOrigin) return undefined;
  return `${url.origin}${url.pathname}`;
}

/** What the guards look at. */
export interface CountContext {
  /** The build's site code (null: no counter). */
  code: string | null;
  /** The host the build targets (null: none). */
  targetHost: string | null;
  protocol: string;
  hostname: string;
  webdriver: boolean;
  doNotTrack: string | null;
  globalPrivacyControl: boolean;
  /** The player's switch. */
  enabled: boolean;
}

/** Why nothing is counted, or null when counting may go ahead. */
export function countRefusal(context: CountContext): 'no-code' | 'host' | 'automation' | 'dnt' | 'gpc' | 'off' | null {
  if (!context.code) return 'no-code';
  if (context.protocol !== 'https:' || !context.targetHost || context.hostname.toLowerCase() !== context.targetHost.toLowerCase()) return 'host';
  if (context.webdriver) return 'automation';
  if (context.doNotTrack === '1') return 'dnt';
  if (context.globalPrivacyControl) return 'gpc';
  if (!context.enabled) return 'off';
  return null;
}

// --- The switch -------------------------------------------------------------

/** Set for this page only while a share link is toured (#722): a tour writes nothing. */
let pageChoice: boolean | null = null;
const listeners = new Set<() => void>();

/** Whether counting is on for this device. Only reads: a tour stays write-free. */
export function loadUsageCountChoice(storage?: Storage): boolean {
  if (pageChoice !== null) return pageChoice;
  return safeGetItem(USAGE_COUNT_STORAGE_KEY, storage) !== 'off';
}

/**
 * Turn counting on or off for this device. During a tour the choice holds
 * for this page and isn't stored, as a tour writes nothing to storage.
 */
export function saveUsageCountChoice(enabled: boolean, storage?: Storage): void {
  if (isTourSession()) pageChoice = enabled;
  else {
    pageChoice = null;
    safeSetItem(USAGE_COUNT_STORAGE_KEY, enabled ? 'on' : 'off', storage);
  }
  for (const listener of [...listeners]) listener();
}

/** Returns the unsubscribe function. */
export function subscribeUsageCountChoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// --- Sending ----------------------------------------------------------------

/**
 * The build's site code. A literal `process.env.NEXT_PUBLIC_…` read, so Next
 * inlines it; read on each call, so tests can stub it.
 */
export function buildSiteCode(): string | null {
  return siteCode(process.env.NEXT_PUBLIC_GOATCOUNTER);
}

/** The host the build targets (next.config.mjs), or null. */
function buildTargetHost(): string | null {
  return process.env.NEXT_PUBLIC_GOATCOUNTER_HOST || null;
}

function browserContext(): CountContext | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { globalPrivacyControl?: unknown };
  return {
    code: buildSiteCode(),
    targetHost: buildTargetHost(),
    protocol: window.location.protocol,
    hostname: window.location.hostname,
    webdriver: nav.webdriver === true,
    doNotTrack: typeof nav.doNotTrack === 'string' ? nav.doNotTrack : null,
    globalPrivacyControl: nav.globalPrivacyControl === true,
    enabled: loadUsageCountChoice(),
  };
}

function randomToken(): string {
  return Math.random().toString(36).slice(2, 7);
}

type Beacon = (url: string) => boolean;

/** sendBeacon, else a keepalive fetch that carries no credentials; never an image. Silent on failure. */
export function sendCount(url: string, nav: Pick<Navigator, 'sendBeacon'> | undefined, fetcher: typeof fetch | undefined): void {
  try {
    const beacon = nav && typeof nav.sendBeacon === 'function' ? (nav.sendBeacon.bind(nav) as Beacon) : null;
    if (beacon?.(url)) return;
  } catch {
    // Fall through to fetch.
  }
  if (typeof fetcher !== 'function') return;
  try {
    void fetcher(url, { method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' }).catch(() => undefined);
  } catch {
    // Dropped.
  }
}

let pageViewSent = false;
const eventsSent = new Set<VisitCountEvent>();

function send(hit: Omit<CountHit, 'rnd'>): boolean {
  const context = browserContext();
  if (!context || countRefusal(context) !== null || !context.code) return false;
  const url = countUrl(context.code, { ...hit, rnd: randomToken() });
  sendCount(url, navigator, typeof fetch === 'function' ? fetch : undefined);
  return true;
}

/** The page view, once per page load. True when it was sent. */
export function countPageView(path: VisitPath): boolean {
  if (pageViewSent) return false;
  const referrer = typeof document === 'undefined' ? undefined : countedReferrer(document.referrer, window.location.origin);
  const sent = send({
    path,
    title: path === '/tour' ? 'Shared house tour' : 'House builder',
    ...(referrer ? { referrer } : {}),
    ...(typeof screen === 'undefined' ? {} : { screen: screen.width }),
  });
  if (sent) pageViewSent = true;
  return sent;
}

/** An action, at most once per visit. True when it was sent. */
export function countEvent(name: VisitCountEvent): boolean {
  if (eventsSent.has(name)) return false;
  const sent = send({ path: name, title: name, event: true });
  if (sent) eventsSent.add(name);
  return sent;
}

/** Tests only: forget what this page counted and any tour-held choice. */
export function resetVisitCountForTests(): void {
  pageViewSent = false;
  eventsSent.clear();
  pageChoice = null;
  listeners.clear();
}
