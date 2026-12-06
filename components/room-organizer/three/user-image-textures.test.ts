import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { noteUserImageStored } from '../lib/user-images';
import { PATTERN_CACHE_CAPACITY } from './texture-lru';
import {
  USER_IMAGE_RETRY_MS,
  keepUserImageTextures,
  resetUserImageScene,
  setUserImageTextureForTests,
  subscribeUserImages,
  userImageReady,
  userImageTexture,
  userImagesVersion,
} from './user-image-textures';

const load = vi.fn<(ref: string) => Promise<THREE.Texture | null>>();
vi.mock('./user-image-loader', () => ({ loadUserImageTexture: (_three: unknown, ref: string) => load(ref) }));

const ref = (n: number): string => `sha256-${n.toString(16).padStart(64, '0')}`;
const engine = THREE as unknown as typeof import('./three-runtime');
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(() => {
  resetUserImageScene();
  load.mockReset();
});

describe('user image textures (#1111)', () => {
  it('keeps every image the house names, however many, and frees the rest', () => {
    const refs = Array.from({ length: PATTERN_CACHE_CAPACITY * 2 }, (_, i) => ref(i));
    const textures = refs.map((each) => {
      const texture = new THREE.Texture();
      setUserImageTextureForTests(each, texture);
      return texture;
    });
    const disposed = textures.map((texture) => vi.spyOn(texture, 'dispose'));
    keepUserImageTextures(refs);
    expect(refs.every(userImageReady)).toBe(true);
    keepUserImageTextures(refs.slice(1));
    expect(userImageReady(refs[0]!)).toBe(false);
    expect(disposed[0]).toHaveBeenCalled();
    expect(disposed.slice(1).every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('bumps the version once per image loaded, never on its own', async () => {
    const texture = new THREE.Texture();
    load.mockResolvedValue(texture);
    const heard = vi.fn();
    const stop = subscribeUserImages(heard);
    const before = userImagesVersion();
    keepUserImageTextures([ref(1)]);
    expect(userImageTexture(engine, ref(1))).toBeNull();
    await settle();
    expect(userImageTexture(engine, ref(1))).toBe(texture);
    expect(userImagesVersion()).toBe(before + 1);
    // Naming the same images again changes nothing.
    keepUserImageTextures([ref(1)]);
    expect(userImagesVersion()).toBe(before + 1);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });

  it('tries a failed image again once it is stored, or after a while', async () => {
    load.mockResolvedValue(null);
    keepUserImageTextures([ref(2)]);
    const now = Date.now();
    expect(userImageTexture(engine, ref(2), now)).toBeNull();
    await settle();
    expect(userImageTexture(engine, ref(2), now + 1)).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    // Stored here (an import, a backup's restore): tried at once.
    const texture = new THREE.Texture();
    load.mockResolvedValue(texture);
    noteUserImageStored(ref(2));
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(userImageReady(ref(2))).toBe(true);

    load.mockResolvedValue(null);
    keepUserImageTextures([ref(3)]);
    expect(userImageTexture(engine, ref(3), now)).toBeNull();
    await settle();
    expect(userImageTexture(engine, ref(3), now + USER_IMAGE_RETRY_MS + Date.now() - now)).toBeNull();
    await settle();
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('tries a failed image again as soon as another tab stored it (#1163)', async () => {
    load.mockResolvedValue(null);
    keepUserImageTextures([ref(5)]);
    expect(userImageTexture(engine, ref(5))).toBeNull();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    const texture = new THREE.Texture();
    load.mockResolvedValue(texture);
    const otherTab = new BroadcastChannel('standalone-room-organizer-user-images');
    otherTab.postMessage(ref(5));
    otherTab.close();
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(userImageReady(ref(5))).toBe(true);
  });

  it('tries again at once when the image was stored while a doomed load was in flight (#1163)', async () => {
    let finish: (texture: THREE.Texture | null) => void = () => undefined;
    load.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    keepUserImageTextures([ref(6)]);
    expect(userImageTexture(engine, ref(6))).toBeNull();
    await settle();
    // Another tab stores it while this tab's read is still out.
    const otherTab = new BroadcastChannel('standalone-room-organizer-user-images');
    otherTab.postMessage(ref(6));
    otherTab.close();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    const texture = new THREE.Texture();
    load.mockResolvedValue(texture);
    // The read began before the write: it finds nothing.
    finish(null);
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    expect(userImageReady(ref(6))).toBe(true);
  });

  it('a load that fails with no image stored meanwhile waits for the retry', async () => {
    load.mockResolvedValue(null);
    keepUserImageTextures([ref(7)]);
    userImageTexture(engine, ref(7));
    await settle();
    expect(userImageTexture(engine, ref(7))).toBeNull();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('drops a load that finishes after the editor unmounted', async () => {
    let finish: (texture: THREE.Texture) => void = () => undefined;
    load.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    keepUserImageTextures([ref(4)]);
    userImageTexture(engine, ref(4));
    await settle();
    resetUserImageScene();
    const texture = new THREE.Texture();
    const dispose = vi.spyOn(texture, 'dispose');
    finish(texture);
    await settle();
    expect(userImageReady(ref(4))).toBe(false);
    expect(dispose).toHaveBeenCalled();
  });
});
