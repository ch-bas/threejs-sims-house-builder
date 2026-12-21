import { describe, expect, it } from 'vitest';
import { STORAGE_KEY } from './constants';
import { CUSTOM_SETS_STORAGE_KEY } from './custom-sets';
import { setLanguage } from './i18n';
import { LIBRARY_KEY_PREFIX } from './library';
import { PASTEBOARD_STORAGE_KEY } from './pasteboard';
import { RECOVERY_STORAGE_KEY } from './persistence';
import {
  albumMeterLine,
  formatStorageSize,
  measureStorage,
  tenantOfKey,
  type MeteredStore,
} from './storage-meter';
import { VERSION_HISTORY_META_KEY, VERSION_HISTORY_STORAGE_KEY, VERSION_KEPT_STORAGE_KEY } from './version-history';

function storeOf(entries: Record<string, string>): MeteredStore {
  const keys = Object.keys(entries);
  return {
    get length() {
      return keys.length;
    },
    key: (index: number) => keys[index] ?? null,
    getItem: (key: string) => entries[key] ?? null,
  };
}

describe('storage meter (#615)', () => {
  it('puts every key with its tenant', () => {
    expect(tenantOfKey(STORAGE_KEY)).toBe('main');
    expect(tenantOfKey(`${LIBRARY_KEY_PREFIX}_index`)).toBe('library');
    expect(tenantOfKey(`${LIBRARY_KEY_PREFIX}cottage`)).toBe('library');
    expect(tenantOfKey(VERSION_HISTORY_STORAGE_KEY)).toBe('restorePoints');
    expect(tenantOfKey(VERSION_HISTORY_META_KEY)).toBe('restorePoints');
    expect(tenantOfKey(VERSION_KEPT_STORAGE_KEY)).toBe('keptVersions');
    expect(tenantOfKey(RECOVERY_STORAGE_KEY)).toBe('recovery');
    expect(tenantOfKey(`${RECOVERY_STORAGE_KEY}-1700000000000-ab12cd`)).toBe('recovery');
    expect(tenantOfKey(PASTEBOARD_STORAGE_KEY)).toBe('pasteboard');
    expect(tenantOfKey(CUSTOM_SETS_STORAGE_KEY)).toBe('customSets');
    expect(tenantOfKey('standalone-room-organizer-achievements')).toBe('settings');
    expect(tenantOfKey('another-project')).toBe('other');
  });

  it('sizes each tenant from key plus value, and lists library houses biggest first', () => {
    const usage = measureStorage(
      storeOf({
        [STORAGE_KEY]: 'x'.repeat(100),
        [`${LIBRARY_KEY_PREFIX}_index`]: 'i'.repeat(10),
        [`${LIBRARY_KEY_PREFIX}small`]: 's'.repeat(5),
        [`${LIBRARY_KEY_PREFIX}big`]: 'b'.repeat(500),
        // A room probe caught mid-save is the library's, but no house.
        [`${LIBRARY_KEY_PREFIX}_probe`]: 'p'.repeat(4),
        'another-project': 'o'.repeat(7),
      })
    );
    expect(usage.byTenant.main).toBe(STORAGE_KEY.length + 100);
    expect(usage.byTenant.library).toBe(
      4 * LIBRARY_KEY_PREFIX.length + '_index'.length + 10 + 5 + 5 + 3 + 500 + '_probe'.length + 4
    );
    expect(usage.byTenant.other).toBe('another-project'.length + 7);
    expect(usage.byTenant.restorePoints).toBe(0);
    expect(usage.libraryHouses.map((row) => row.slot)).toEqual(['big', 'small']);
    expect(usage.total).toBe(Object.values(usage.byTenant).reduce((sum, chars) => sum + chars, 0));
  });

  it('measures blocked storage as empty instead of throwing', () => {
    const blocked: MeteredStore = {
      length: 1,
      key: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      getItem: () => null,
    };
    expect(measureStorage(blocked).total).toBe(0);
    expect(measureStorage(null).total).toBe(0);
  });

  it('formats sizes', () => {
    expect(formatStorageSize(512)).toBe('512 B');
    expect(formatStorageSize(2048)).toBe('2.0 KB');
    expect(formatStorageSize(300 * 1024)).toBe('300 KB');
    expect(formatStorageSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('writes the size the way the shown language does (#1279)', async () => {
    await setLanguage('fr');
    try {
      expect(formatStorageSize(512)).toBe('512 o');
      expect(formatStorageSize(2048)).toBe('2,0 Ko');
      expect(formatStorageSize(5 * 1024 * 1024)).toBe('5,0 Mo');
      await setLanguage('de');
      expect(formatStorageSize(5 * 1024 * 1024)).toBe('5,0 MB');
    } finally {
      await setLanguage('en');
    }
  });
});

describe('storage meter: the Album line (#912)', () => {
  it('shows the album’s photos and bytes on a line of its own', () => {
    expect(albumMeterLine({ photos: 3, bytes: 3 * 1024 * 1024, state: 'persistent' })).toEqual({
      label: 'Photo album',
      count: '3 photos',
      size: '3.0 MB',
      note: 'Kept in this browser’s database, outside the space above. Backups don’t include photos.',
    });
    expect(albumMeterLine({ photos: 1, bytes: 2048, state: 'persistent' })).toMatchObject({ count: '1 photo', size: '2.0 KB' });
  });

  it('says a memory album goes with the tab, and a newer page’s album can’t be sized', () => {
    expect(albumMeterLine({ photos: 2, bytes: 4096, state: 'session' })).toEqual({
      label: 'Photo album',
      count: '2 photos',
      size: '4.0 KB',
      note: 'This browser won’t store the album: these photos go when the tab closes.',
    });
    const blocked = albumMeterLine({ photos: 0, bytes: 0, state: 'blocked' });
    expect(blocked).toMatchObject({ label: 'Photo album', count: null, size: null });
    expect(blocked?.note).toMatch(/^A newer version of this page holds the album/);
  });

  it('has no line for an empty or unread album', () => {
    expect(albumMeterLine(null)).toBeNull();
    expect(albumMeterLine({ photos: 0, bytes: 0, state: 'persistent' })).toBeNull();
    expect(albumMeterLine({ photos: 0, bytes: 0, state: 'session' })).toBeNull();
    expect(albumMeterLine({ photos: Number.NaN, bytes: 10, state: 'persistent' })).toBeNull();
  });
});
