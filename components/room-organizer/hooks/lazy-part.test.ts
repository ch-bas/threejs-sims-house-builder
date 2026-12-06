import { describe, expect, it, vi } from 'vitest';
import { OPTIONAL_CHUNK_ATTRIBUTE } from '../lib/language-boot';
import { lazyPart, loadOptionalChunk } from './lazy-part';

describe('lazy parts (#732 budget)', () => {
  it('loads once, then hands the module over at once and tells its listeners', async () => {
    const load = vi.fn(() => Promise.resolve({ answer: 42 }));
    const part = lazyPart(load);
    const listener = vi.fn();
    part.subscribe(listener);
    expect(part.loaded()).toBeNull();
    const [first, second] = await Promise.all([part.preload(), part.preload()]);
    expect(first).toEqual({ answer: 42 });
    expect(second).toBe(first);
    expect(part.loaded()).toBe(first);
    expect(load).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    await part.preload();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('a failed load resolves to null, and the next use tries again', async () => {
    const load = vi.fn<() => Promise<{ ok: true }>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true });
    const part = lazyPart(load);
    expect(await part.preload()).toBeNull();
    expect(part.loaded()).toBeNull();
    expect(await part.preload()).toEqual({ ok: true });
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('a lazy chunk never reloads the page', () => {
  it('marks the scripts its import adds optional, and only those', async () => {
    const make = () => {
      const attributes = new Set<string>();
      return { attributes, setAttribute: (name: string) => attributes.add(name) };
    };
    const old = make();
    const scripts = [old];
    vi.stubGlobal('document', { getElementsByTagName: () => [...scripts] });
    try {
      const added = make();
      const loaded = await loadOptionalChunk(() => {
        scripts.push(added);
        return Promise.resolve('module');
      });
      expect(loaded).toBe('module');
      expect(added.attributes.has(OPTIONAL_CHUNK_ATTRIBUTE)).toBe(true);
      expect(old.attributes.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
