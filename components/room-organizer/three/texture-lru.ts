/**
 * Tiny LRU cache for procedural texture masters (floor/wall/roof/label
 * CanvasTextures). The caches are keyed partly on user-pickable colours, so
 * without a cap, dragging a colour input leaks one permanent 256px canvas +
 * GPU texture per unique colour for the whole session. On insert beyond the
 * cap the least-recently-used master is evicted and `.dispose()`d.
 *
 * Evicting a master is safe for meshes already on screen: callers receive
 * `.clone()`s, and in three.js the GL texture behind a shared `Source` is
 * refcounted per user (`WebGLTextures.deallocateTexture` decrements
 * `usedTimes` and only deletes at zero), so disposing the evicted master
 * never frees an image a live clone still renders.
 */

/** Default cap per texture cache — comfortably above the handful of
 * pattern/colour combos a real layout uses at once. */
export const TEXTURE_CACHE_CAPACITY = 32;

/**
 * Cap for the floor and wall pattern masters, which are 512 px on desktop
 * and tablet (#757): 12 colours of 1.3 MB with mipmaps, about 16 MB a cache.
 */
export const PATTERN_CACHE_CAPACITY = 12;

/** Every cache made, for `clearTextureCaches`. They are module-level and few. */
const caches = new Set<{ clear(): void; readonly size: number }>();

/**
 * Empty every texture cache (#559): when the editor unmounts. Only clones are
 * on the GPU, but each master holds its canvas, up to 32 a cache, for as long
 * as the page lives otherwise.
 */
export function clearTextureCaches(): void {
  for (const cache of caches) cache.clear();
}

/** How many masters every cache holds together: for tests and the unmount probe. */
export function textureCacheEntries(): number {
  let entries = 0;
  for (const cache of caches) entries += cache.size;
  return entries;
}

export class DisposableLruCache<T extends { dispose(): void }> {
  /** Map iteration order doubles as recency order: oldest entry first. */
  private readonly entries = new Map<string, T>();

  constructor(private readonly capacity: number = TEXTURE_CACHE_CAPACITY) {
    if (capacity < 1) throw new Error('DisposableLruCache capacity must be >= 1');
    caches.add(this);
  }

  /** Dispose and drop every entry. */
  clear(): void {
    const values = [...this.entries.values()];
    this.entries.clear();
    for (const value of values) value.dispose();
  }

  /** Returns the cached value (marking it most-recently-used) or undefined. */
  get(key: string): T | undefined {
    const value = this.entries.get(key);
    if (value !== undefined) {
      this.entries.delete(key);
      this.entries.set(key, value);
    }
    return value;
  }

  /** Inserts as most-recently-used; evicts + disposes the LRU entry beyond capacity. */
  set(key: string, value: T): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.capacity) {
      const oldestKey = this.entries.keys().next().value as string;
      const oldest = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      oldest?.dispose();
    }
  }

  get size(): number {
    return this.entries.size;
  }
}
