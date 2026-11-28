import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTourPhaseForTests, setTourPhase, tourPhase } from './tour-session';
import {
  USAGE_COUNT_STORAGE_KEY,
  VISIT_COUNT_EVENTS,
  countEvent,
  countPageView,
  countRefusal,
  countUrl,
  countedReferrer,
  loadUsageCountChoice,
  resetVisitCountForTests,
  saveUsageCountChoice,
  sendCount,
  siteCode,
  subscribeUsageCountChoice,
  visitPath,
  type CountContext,
} from './visit-count';

// The anonymous visit count (#1037).

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const OK: CountContext = {
  code: 'housebuilder',
  targetHost: 'ch-bas.github.io',
  protocol: 'https:',
  hostname: 'ch-bas.github.io',
  webdriver: false,
  doNotTrack: null,
  globalPrivacyControl: false,
  online: true,
  enabled: true,
};

function query(url: string): Record<string, string> {
  return Object.fromEntries(new URL(url).searchParams);
}

describe('the count URL', () => {
  it('goes to the site code endpoint with count.js parameter names', () => {
    const url = countUrl('housebuilder', { path: '/', title: 'House builder', screen: 1440, rnd: 'abcde' });
    expect(url.startsWith('https://housebuilder.goatcounter.com/count?')).toBe(true);
    expect(query(url)).toEqual({ p: '/', t: 'House builder', s: '1440', rnd: 'abcde' });
    expect(new URL(url).hash).toBe('');
  });

  it('marks an event with e=true and leaves out what is empty', () => {
    const url = countUrl('housebuilder', { path: 'photo', title: 'photo', event: true, rnd: 'x1' });
    expect(query(url)).toEqual({ p: 'photo', t: 'photo', e: 'true', rnd: 'x1' });
  });

  it('counts a share link as /tour, never its hash or a query', () => {
    expect(visitPath('#layout=2.AAAAhouse-data')).toBe('/tour');
    expect(visitPath('')).toBe('/');
    expect(visitPath('#layout=')).toBe('/');
    expect(visitPath('#other')).toBe('/');
    const url = countUrl('housebuilder', { path: visitPath('#layout=2.secret'), title: 'Shared house tour', rnd: 'r' });
    expect(url).not.toContain('secret');
    expect(url).not.toContain('#');
    expect(query(url).p).toBe('/tour');
  });

  it('keeps only another site’s origin as the referrer', () => {
    const page = 'https://ch-bas.github.io';
    expect(countedReferrer('https://news.example.com/item?id=4#c', page)).toBe('https://news.example.com');
    expect(countedReferrer('https://user:pw@news.example.com:8443/a/b', page)).toBe('https://news.example.com:8443');
    expect(countedReferrer('https://ch-bas.github.io/threejs-sims-house-builder/#layout=2.x', page)).toBeUndefined();
    expect(countedReferrer('', page)).toBeUndefined();
    expect(countedReferrer('not a url', page)).toBeUndefined();
    expect(countedReferrer('android-app://com.x/', page)).toBeUndefined();
    const url = countUrl('housebuilder', { path: '/', title: 't', referrer: 'https://news.example.com', rnd: 'r' });
    expect(query(url).r).toBe('https://news.example.com');
  });

  it('reads the site code as one DNS label, else no counter', () => {
    expect(siteCode('housebuilder')).toBe('housebuilder');
    expect(siteCode(' HouseBuilder ')).toBe('housebuilder');
    for (const bad of [undefined, '', '  ', 'a.b', 'x/y', '-x', 'evil.com?']) expect(siteCode(bad)).toBeNull();
  });
});

describe('the guards', () => {
  it('counts only with a code, on the target host over https, for a person who allows it', () => {
    expect(countRefusal(OK)).toBeNull();
    expect(countRefusal({ ...OK, code: null })).toBe('no-code');
    expect(countRefusal({ ...OK, targetHost: null })).toBe('host');
    expect(countRefusal({ ...OK, hostname: 'localhost' })).toBe('host');
    expect(countRefusal({ ...OK, hostname: '127.0.0.1' })).toBe('host');
    expect(countRefusal({ ...OK, protocol: 'file:', hostname: '' })).toBe('host');
    expect(countRefusal({ ...OK, protocol: 'http:' })).toBe('host');
    expect(countRefusal({ ...OK, hostname: 'CH-BAS.github.io' })).toBeNull();
    expect(countRefusal({ ...OK, webdriver: true })).toBe('automation');
    expect(countRefusal({ ...OK, doNotTrack: '1' })).toBe('dnt');
    expect(countRefusal({ ...OK, doNotTrack: '0' })).toBeNull();
    expect(countRefusal({ ...OK, globalPrivacyControl: true })).toBe('gpc');
    expect(countRefusal({ ...OK, online: false })).toBe('offline');
    expect(countRefusal({ ...OK, enabled: false })).toBe('off');
  });
});

describe('sending', () => {
  it('posts a credential-free keepalive fetch, and drops a failure silently', async () => {
    const fetcher = vi.fn(() => Promise.reject(new Error('offline')));
    const error = vi.spyOn(console, 'error');
    sendCount('https://x.goatcounter.com/count', fetcher as unknown as typeof fetch);
    await Promise.resolve();
    expect(fetcher).toHaveBeenCalledWith('https://x.goatcounter.com/count', { method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' });
    const throwing = (): never => {
      throw new Error('blocked');
    };
    expect(() => sendCount('u', throwing as unknown as typeof fetch)).not.toThrow();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('sends nothing without fetch', () => {
    expect(() => sendCount('u', undefined)).not.toThrow();
  });
});

describe('a visit', () => {
  let storage: MemoryStorage;
  let beacons: string[];
  let sendBeacon: ReturnType<typeof vi.fn>;
  let nav: {
    webdriver: boolean;
    doNotTrack: string | null;
    msDoNotTrack?: string;
    globalPrivacyControl?: boolean;
    onLine: boolean;
    sendBeacon(url: string): boolean;
  };
  let win: { location: Record<string, string>; localStorage: unknown; doNotTrack?: string };

  beforeEach(() => {
    resetVisitCountForTests();
    resetTourPhaseForTests();
    storage = new MemoryStorage();
    beacons = [];
    sendBeacon = vi.fn(() => true);
    nav = { webdriver: false, doNotTrack: null, onLine: true, sendBeacon: sendBeacon as unknown as (url: string) => boolean };
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        beacons.push(url);
        return Promise.resolve(new Response(null, { status: 204 }));
      })
    );
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER', 'housebuilder');
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER_HOST', 'ch-bas.github.io');
    win = {
      location: { protocol: 'https:', hostname: 'ch-bas.github.io', origin: 'https://ch-bas.github.io', hash: '' },
      localStorage: storage,
    };
    vi.stubGlobal('window', win);
    vi.stubGlobal('navigator', nav);
    vi.stubGlobal('document', { referrer: 'https://search.example/?q=house' });
    vi.stubGlobal('screen', { width: 390 });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    resetVisitCountForTests();
    resetTourPhaseForTests();
  });

  it('sends one page view per page load', () => {
    expect(countPageView('/')).toBe(true);
    expect(countPageView('/')).toBe(false);
    expect(beacons).toHaveLength(1);
    const params = query(beacons[0] ?? '');
    expect(params).toMatchObject({ p: '/', r: 'https://search.example', s: '390' });
    expect(params.e).toBeUndefined();
    expect(params.rnd).toMatch(/^[a-z0-9]{1,5}$/);
  });

  it('never uses sendBeacon, which sends the counter’s cookies, while fetch exists', () => {
    countPageView('/');
    countEvent('photo');
    expect(beacons).toHaveLength(2);
    expect(sendBeacon).not.toHaveBeenCalled();
    const fetcher = vi.mocked(fetch);
    for (const [, init] of fetcher.mock.calls) expect(init).toEqual({ method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' });
  });

  it('sends nothing, not even a beacon, without fetch', () => {
    vi.stubGlobal('fetch', undefined);
    countEvent('photo');
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it('counts each event at most once per visit, with e=true and its fixed name', () => {
    for (const name of VISIT_COUNT_EVENTS) {
      expect(countEvent(name)).toBe(true);
      expect(countEvent(name)).toBe(false);
    }
    expect(beacons.map((url) => query(url).p)).toEqual([...VISIT_COUNT_EVENTS]);
    for (const url of beacons) expect(query(url).e).toBe('true');
  });

  it('sends nothing without a site code (the kill switch)', () => {
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER', '');
    expect(countPageView('/')).toBe(false);
    expect(countEvent('photo')).toBe(false);
    expect(beacons).toEqual([]);
  });

  it('sends nothing off the target host, in an automated browser, under any DNT flag or GPC, or offline', () => {
    vi.stubGlobal('window', { location: { protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:3000', hash: '' }, localStorage: storage });
    expect(countEvent('photo')).toBe(false);
    vi.stubGlobal('window', win);
    nav.webdriver = true;
    expect(countEvent('photo')).toBe(false);
    nav.webdriver = false;
    nav.doNotTrack = '1';
    expect(countEvent('photo')).toBe(false);
    nav.doNotTrack = null;
    win.doNotTrack = '1';
    expect(countEvent('photo')).toBe(false);
    delete win.doNotTrack;
    nav.msDoNotTrack = '1';
    expect(countEvent('photo')).toBe(false);
    delete nav.msDoNotTrack;
    nav.onLine = false;
    expect(countEvent('photo')).toBe(false);
    nav.onLine = true;
    nav.globalPrivacyControl = true;
    expect(countEvent('photo')).toBe(false);
    expect(countPageView('/')).toBe(false);
    expect(beacons).toEqual([]);
    // A refused event isn't spent: allowed later, it counts.
    nav.globalPrivacyControl = false;
    expect(countEvent('photo')).toBe(true);
  });

  it('stops counting as soon as the switch is turned off', () => {
    expect(countEvent('explore')).toBe(true);
    saveUsageCountChoice(false);
    expect(countEvent('photo')).toBe(false);
    expect(countPageView('/')).toBe(false);
    expect(beacons).toHaveLength(1);
  });

  it('stops counting when turned off even if storage can’t keep the choice (a full quota)', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    win.localStorage = full;
    expect(countEvent('explore')).toBe(true);
    saveUsageCountChoice(false);
    expect(loadUsageCountChoice()).toBe(false);
    expect(countEvent('photo')).toBe(false);
    expect(countPageView('/')).toBe(false);
    expect(beacons).toHaveLength(1);
  });
});

describe('the switch', () => {
  beforeEach(() => {
    resetVisitCountForTests();
    resetTourPhaseForTests();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    resetVisitCountForTests();
    resetTourPhaseForTests();
  });

  it('is on unless this device turned it off, and reading writes nothing', () => {
    const storage = new MemoryStorage();
    const set = vi.spyOn(storage, 'setItem');
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(true);
    expect(set).not.toHaveBeenCalled();
    storage.setItem(USAGE_COUNT_STORAGE_KEY, 'garbage');
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(true);
    storage.setItem(USAGE_COUNT_STORAGE_KEY, 'off');
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(false);
    saveUsageCountChoice(false, storage as unknown as Storage);
    expect(storage.getItem(USAGE_COUNT_STORAGE_KEY)).toBe('off');
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(false);
    saveUsageCountChoice(true, storage as unknown as Storage);
    expect(storage.getItem(USAGE_COUNT_STORAGE_KEY)).toBe('on');
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    expect(loadUsageCountChoice(broken)).toBe(true);
    expect(() => saveUsageCountChoice(false, broken)).not.toThrow();
  });

  it('holds a choice made during a share-link tour for the page only, writing nothing', () => {
    vi.stubGlobal('window', { location: { hash: '#layout=2.abc' } });
    const storage = new MemoryStorage();
    const set = vi.spyOn(storage, 'setItem');
    const listener = vi.fn();
    const stop = subscribeUsageCountChoice(listener);
    saveUsageCountChoice(false, storage as unknown as Storage);
    expect(set).not.toHaveBeenCalled();
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('stores a choice made during a tour once the visitor keeps a copy, so switch and storage agree', () => {
    vi.stubGlobal('window', { location: { hash: '#layout=2.abc' } });
    expect(tourPhase()).toBe('touring');
    const storage = new MemoryStorage();
    saveUsageCountChoice(true, storage as unknown as Storage);
    saveUsageCountChoice(false, storage as unknown as Storage);
    expect(storage.getItem(USAGE_COUNT_STORAGE_KEY)).toBeNull();
    setTourPhase('kept');
    expect(storage.getItem(USAGE_COUNT_STORAGE_KEY)).toBe('off');
    expect(loadUsageCountChoice(storage as unknown as Storage)).toBe(false);
    // Stored once: a later phase change writes nothing more.
    storage.removeItem(USAGE_COUNT_STORAGE_KEY);
    setTourPhase('none');
    expect(storage.getItem(USAGE_COUNT_STORAGE_KEY)).toBeNull();
  });
});
