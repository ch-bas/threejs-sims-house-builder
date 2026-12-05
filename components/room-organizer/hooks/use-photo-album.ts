import { useEffect, useState, type RefObject } from 'react';
import type { AlbumMeasure, AlbumPhoto, AlbumState } from '../lib/photo-album';

export interface PhotoAlbumState {
  /** The house's photos, newest first; null while the album opens. */
  photos: AlbumPhoto[] | null;
  /** Where the album lives (lib/photo-album `AlbumState`). */
  state: AlbumState;
}

/**
 * One house's album (#912), read as the photo bar mounts and again on
 * every save or delete, in this tab or another (a BroadcastChannel). The
 * album module loads with `import()`, so it stays out of the first-load
 * bundle until photo mode opens.
 */
export function usePhotoAlbum(houseId: string | undefined): PhotoAlbumState {
  const [album, setAlbum] = useState<PhotoAlbumState>({ photos: null, state: 'persistent' });
  useEffect(() => {
    if (!houseId) {
      setAlbum({ photos: [], state: 'persistent' });
      return undefined;
    }
    let live = true;
    let unsubscribe: (() => void) | null = null;
    void import('../lib/photo-album').then((lib) => {
      if (!live) return;
      const load = (): void => {
        void lib
          .openAlbum()
          .then(async (store) => {
            const photos = await store.listHouse(houseId);
            if (live) setAlbum({ photos: photos.reverse(), state: store.state });
          })
          .catch(() => {
            if (live) setAlbum({ photos: [], state: 'session' });
          });
      };
      load();
      unsubscribe = lib.subscribeAlbum(load);
    });
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [houseId]);
  return album;
}

/**
 * What the whole album holds and where it lives (#912), for the Storage &
 * backup meter's Album line. Nothing happens until `active` (the card is on
 * screen): the album module isn't loaded and the database isn't opened at
 * boot, even with the drawer's last tab on Manage. While active it is
 * measured again on every save or delete, in this tab or another; an older
 * answer that arrives after a newer one is dropped. Null until measured.
 */
export function useAlbumUsage(active: boolean): AlbumMeasure | null {
  const [usage, setUsage] = useState<AlbumMeasure | null>(null);
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    let asked = 0;
    let unsubscribe: (() => void) | null = null;
    void import('../lib/photo-album').then((lib) => {
      if (!live) return;
      const measure = (): void => {
        asked += 1;
        const ask = asked;
        void lib.measureAlbum().then(
          (measured) => {
            if (live && ask === asked) setUsage(measured);
          },
          () => {
            if (live && ask === asked) setUsage(null);
          },
        );
      };
      measure();
      unsubscribe = lib.subscribeAlbum(measure);
    });
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [active]);
  return usage;
}

/**
 * Whether `ref`'s element is laid out: false inside the closed drawer
 * (display: none, a 0 × 0 box) and true while the drawer shows it, scrolled
 * to or not. Where ResizeObserver is missing (tests, old browsers) it
 * counts as shown.
 */
export function useShown(ref: RefObject<Element | null>): boolean {
  const [shown, setShown] = useState(() => typeof ResizeObserver === 'undefined');
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (box) setShown(box.width > 0 || box.height > 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return shown;
}
