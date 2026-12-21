import { STORAGE_KEY } from './constants';
import { CUSTOM_SETS_STORAGE_KEY } from './custom-sets';
import { DESIGN_OPTIONS_KEY, DESIGN_OPTIONS_SAVED_KEY } from './design-options';
import { localiseDecimal } from './format';
import { GARDEN_STORAGE_KEY } from './garden-care';
import { t } from './i18n';
import { LIBRARY_KEY_PREFIX, libraryHouseSlot } from './library';
import { MY_FURNITURE_STORAGE_KEY } from './my-furniture';
import { PASTEBOARD_STORAGE_KEY } from './pasteboard';
import { isRecoveryKey } from './persistence';
import {
  MAX_STORAGE_ENTRY_CHARS,
  VERSION_HISTORY_META_KEY,
  VERSION_HISTORY_STORAGE_KEY,
  VERSION_KEPT_STORAGE_KEY,
} from './version-history';

/**
 * What each part of the editor holds in this browser's localStorage (#615):
 * the Manage tab's storage meter. Sized from what is actually stored — key
 * plus value, in characters, the unit browsers count the quota in — so the
 * meter matches what a failed save runs into. Pure: the store is passed in.
 */

/** Every key this app writes starts with this. */
export const APP_KEY_PREFIX = 'standalone-room-organizer-';

/**
 * Who a stored key belongs to. `settings` is any other key of this app
 * (achievements, recent colours, the open tab…); `other` is a key some other
 * page on this origin wrote — GitHub Pages serves many projects from one
 * origin, and they share the quota.
 */
export type StorageTenant =
  | 'main'
  | 'library'
  | 'restorePoints'
  | 'keptVersions'
  | 'recovery'
  | 'pasteboard'
  | 'customSets'
  | 'myFurniture'
  | 'garden'
  | 'settings'
  | 'other';

/** Display order, biggest worry first. */
export const STORAGE_TENANTS: readonly StorageTenant[] = [
  'main',
  'library',
  'restorePoints',
  'keptVersions',
  'recovery',
  'pasteboard',
  'customSets',
  'myFurniture',
  'garden',
  'settings',
  'other',
];

export const TENANT_LABELS: Readonly<Record<StorageTenant, string>> = {
  get main() {
    return t('storage.tenantMain');
  },
  get library() {
    return t('storage.tenantLibrary');
  },
  get restorePoints() {
    return t('storage.tenantRestorePoints');
  },
  get keptVersions() {
    return t('storage.tenantKeptVersions');
  },
  get recovery() {
    return t('storage.tenantRecovery');
  },
  get pasteboard() {
    return t('storage.tenantPasteboard');
  },
  get customSets() {
    return t('storage.tenantCustomSets');
  },
  get myFurniture() {
    return t('furniture.title');
  },
  // The growing gardens kept beside the houses (#1122).
  get garden() {
    return t('seasons.tenantGarden');
  },
  get settings() {
    return t('storage.tenantSettings');
  },
  get other() {
    return t('storage.tenantOther');
  },
};

/**
 * The most localStorage any major browser gives one origin, in characters
 * (see `MAX_STORAGE_ENTRY_CHARS`): what the meter fills against.
 */
export const STORAGE_QUOTA_CHARS = MAX_STORAGE_ENTRY_CHARS;

export function tenantOfKey(key: string): StorageTenant {
  if (key === STORAGE_KEY) return 'main';
  if (key.startsWith(LIBRARY_KEY_PREFIX)) return 'library';
  // Design options (#1113) are whole houses kept like library copies.
  if (key === DESIGN_OPTIONS_KEY || key === DESIGN_OPTIONS_SAVED_KEY) return 'library';
  if (key === VERSION_HISTORY_STORAGE_KEY || key === VERSION_HISTORY_META_KEY) return 'restorePoints';
  if (key === VERSION_KEPT_STORAGE_KEY) return 'keptVersions';
  if (isRecoveryKey(key)) return 'recovery';
  if (key === PASTEBOARD_STORAGE_KEY) return 'pasteboard';
  if (key === CUSTOM_SETS_STORAGE_KEY) return 'customSets';
  if (key === MY_FURNITURE_STORAGE_KEY) return 'myFurniture';
  if (key === GARDEN_STORAGE_KEY) return 'garden';
  if (key.startsWith(APP_KEY_PREFIX)) return 'settings';
  return 'other';
}

export interface StorageUsage {
  /** Characters per tenant, key plus value. */
  byTenant: Record<StorageTenant, number>;
  /** Everything on this origin, this app or not. */
  total: number;
  /** One row per stored library house, biggest first. */
  libraryHouses: { slot: string; chars: number }[];
}

export type MeteredStore = Pick<Storage, 'length' | 'key' | 'getItem'>;

function emptyTenants(): Record<StorageTenant, number> {
  return { main: 0, library: 0, restorePoints: 0, keptVersions: 0, recovery: 0, pasteboard: 0, customSets: 0, myFurniture: 0, garden: 0, settings: 0, other: 0 };
}

/** Tally what `store` holds. Never throws: unreadable storage measures as empty. */
export function measureStorage(store: MeteredStore | null): StorageUsage {
  const byTenant = emptyTenants();
  const libraryHouses: { slot: string; chars: number }[] = [];
  let total = 0;
  if (!store) return { byTenant, total, libraryHouses };
  try {
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key === null) continue;
      const chars = key.length + (store.getItem(key)?.length ?? 0);
      byTenant[tenantOfKey(key)] += chars;
      total += chars;
      const slot = libraryHouseSlot(key);
      if (slot !== null) libraryHouses.push({ slot, chars });
    }
  } catch {
    return { byTenant: emptyTenants(), total: 0, libraryHouses: [] };
  }
  libraryHouses.sort((a, b) => b.chars - a.chars || a.slot.localeCompare(b.slot));
  return { byTenant, total, libraryHouses };
}

/**
 * A size for people: characters shown as bytes, which they are for the
 * plain-ASCII JSON the editor stores.
 */
export function formatStorageSize(chars: number): string {
  if (chars < 1024) return t('format.bytes', { size: String(chars) });
  if (chars < 1024 * 1024) return t('format.kilobytes', { size: localiseDecimal((chars / 1024).toFixed(chars < 10 * 1024 ? 1 : 0)) });
  return t('format.megabytes', { size: localiseDecimal((chars / (1024 * 1024)).toFixed(1)) });
}

/** What the photo album holds and where it lives (lib/photo-album `AlbumMeasure`). */
export interface AlbumMeterUsage {
  photos: number;
  bytes: number;
  /** lib/photo-album `AlbumState`. */
  state: 'persistent' | 'session' | 'blocked';
}

/** The meter's Album line (#912): its label, photo count, size and where the photos live. */
export interface AlbumMeterLine {
  label: string;
  /** Null when this page can't read the album (a newer page holds it). */
  count: string | null;
  size: string | null;
  note: string;
}

/**
 * The Album line under the meter (#912), from the album's own byte count.
 * The album lives in IndexedDB, not localStorage, so it is a line of its
 * own and never part of the bar or the quota above. Its note says where
 * the photos are: the database, this tab only (the album's own sentence),
 * or a newer page's database, whose size this page can't read. Null with
 * no photos, except when blocked, where they can't be counted.
 */
export function albumMeterLine(usage: AlbumMeterUsage | null): AlbumMeterLine | null {
  if (!usage) return null;
  const label = t('storage.tenantAlbum');
  if (usage.state === 'blocked') return { label, count: null, size: null, note: t('panelsBView.albumStateBlocked') };
  if (!(usage.photos > 0)) return null;
  return {
    label,
    count: t('storage.albumPhotos', { count: usage.photos }),
    size: formatStorageSize(Math.max(0, Math.round(usage.bytes))),
    note: t(usage.state === 'session' ? 'panelsBView.albumStateSession' : 'storage.albumApart'),
  };
}
