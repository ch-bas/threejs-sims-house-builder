// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryPlanImageBackend } from './plan-image-store';
import { USER_IMAGE_WAIT_MS, keepUserImage, setUserImageBackendForTests } from './user-image-store';
import { noteUserImageStored, subscribeUserImageStored } from './user-images';

const CHANNEL = 'standalone-room-organizer-user-images';
const IMAGE = 'data:image/jpeg;base64,/9j/AAAA';
const REF = `sha256-${'c'.repeat(64)}`;
/** A message on a BroadcastChannel arrives in a later task. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

const stops: (() => void)[] = [];
const channels: BroadcastChannel[] = [];

/** Another tab's end of the channel. */
function otherTab(): { channel: BroadcastChannel; heard: unknown[] } {
  const channel = new BroadcastChannel(CHANNEL);
  const heard: unknown[] = [];
  channel.onmessage = (event: MessageEvent) => heard.push(event.data);
  channels.push(channel);
  return { channel, heard };
}

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  for (const channel of channels.splice(0)) channel.close();
  setUserImageBackendForTests(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('own images across tabs (#1163)', () => {
  it('hears at once an image another tab stored', async () => {
    const heard = vi.fn();
    stops.push(subscribeUserImageStored(heard));
    otherTab().channel.postMessage(REF);
    await settle();
    expect(heard).toHaveBeenCalledWith(REF);
  });

  it('ignores anything on the channel that is not an image ref', async () => {
    const heard = vi.fn();
    stops.push(subscribeUserImageStored(heard));
    const { channel } = otherTab();
    channel.postMessage('not-a-ref');
    channel.postMessage({ ref: REF });
    await settle();
    expect(heard).not.toHaveBeenCalled();
  });

  it('tells other tabs about an image stored in IndexedDB, never one kept for this session only', async () => {
    stops.push(subscribeUserImageStored(() => undefined));
    const tab = otherTab();
    setUserImageBackendForTests(createMemoryPlanImageBackend(new Map()));
    const kept = await keepUserImage(IMAGE);
    await settle();
    expect(kept?.stored).toBe(true);
    expect(tab.heard).toEqual([kept!.ref]);

    setUserImageBackendForTests(null);
    await keepUserImage(IMAGE);
    await settle();
    expect(tab.heard).toEqual([kept!.ref]);
  });

  it('tells other tabs nothing when the image was in the store already (a backup restore of many)', async () => {
    stops.push(subscribeUserImageStored(() => undefined));
    const tab = otherTab();
    setUserImageBackendForTests(createMemoryPlanImageBackend(new Map()));
    await keepUserImage(IMAGE);
    await keepUserImage(IMAGE);
    await keepUserImage(IMAGE);
    await settle();
    expect(tab.heard).toHaveLength(1);
  });

  it('tells other tabs of a write that outlived the wait once it is confirmed, never of one that failed', async () => {
    stops.push(subscribeUserImageStored(() => undefined));
    const tab = otherTab();
    const records = new Map<string, string>();
    let land: () => void = () => undefined;
    let landed = false;
    let putCalled: () => void = () => undefined;
    const putStarted = new Promise<void>((resolve) => {
      putCalled = resolve;
    });
    setUserImageBackendForTests({
      get: (ref) => Promise.resolve(landed ? (records.get(ref) ?? null) : null),
      put: (ref, image) =>
        new Promise<void>((resolve) => {
          putCalled();
          land = () => {
            records.set(ref, image);
            landed = true;
            resolve();
          };
        }),
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const keeping = keepUserImage(IMAGE);
    // Hashing is async and slow on a busy runner: the wait starts only once the
    // write is under way, so advance the clock after the put has begun.
    await putStarted;
    await vi.advanceTimersByTimeAsync(USER_IMAGE_WAIT_MS + 1);
    const kept = await keeping;
    vi.useRealTimers();
    expect(kept?.stored).toBe(false);
    await settle();
    expect(tab.heard).toEqual([]);
    land();
    await settle();
    expect(tab.heard).toEqual([kept!.ref]);
  });

  it('posts even before anything here listens, and hears its own image once', async () => {
    const tab = otherTab();
    noteUserImageStored(REF, true);
    await settle();
    expect(tab.heard).toEqual([REF]);
    const heard = vi.fn();
    stops.push(subscribeUserImageStored(heard));
    noteUserImageStored(REF, true);
    await settle();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(tab.heard).toEqual([REF, REF]);
  });

  it('without BroadcastChannel, retries every image when the tab is shown again', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    vi.resetModules();
    const fresh = await import('./user-images');
    const heard = vi.fn();
    stops.push(fresh.subscribeUserImageStored(heard));
    expect(() => fresh.noteUserImageStored(REF, true)).not.toThrow();
    expect(heard).toHaveBeenLastCalledWith(REF);
    heard.mockClear();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(heard).not.toHaveBeenCalled();
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(heard).toHaveBeenCalledWith(null);
    // The last listener gone: nothing is told any more.
    for (const stop of stops.splice(0)) stop();
    heard.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(heard).not.toHaveBeenCalled();
    visibility.mockRestore();
  });
});
