import { afterEach, describe, expect, it } from 'vitest';
import { describeRestore, type RestoreReport } from '../backup';
import { describeContents } from '../backup-file';
import { backupReminderMessage } from '../backup-reminder';
import { trimmedHouseNotice } from '../persistence';
import { shareFailureMessage } from '../share';
import { TENANT_LABELS } from '../storage-meter';
import { KEEP_REFUSAL_TEXT } from '../version-history';
import { setLanguage } from './index';

const report = (over: Partial<RestoreReport> = {}): RestoreReport => ({
  library: 2,
  restorePoints: 1,
  keptVersions: 0,
  recoveryCopies: 0,
  received: 0,
  customSets: 0,
  settings: 0,
  invalid: 0,
  skipped: { restorePoints: 0, keptVersions: 0, recoveryCopies: 0, customSets: 0, received: [] },
  failed: [],
  restorePointsDropped: 0,
  ...over,
});

const summary = { hasHouse: true, library: 3, restorePoints: 1, keptVersions: 0, received: 0, customSets: 0, invalid: 1 };

describe('storage messages in German and Turkish (#1040)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('keeps English as it was', () => {
    expect(describeRestore(report())).toBe('Added 2 saved layouts, 1 restore point. Nothing here was replaced or deleted.');
    expect(describeContents(summary)).toBe('a house, 3 saved layouts, 1 restore point; 1 part can’t be read');
    expect(trimmedHouseNotice({ overCap: { items: 2, walls: 1, zones: 0 }, porchDoors: 0, unusableWalls: 0 })).toBe(
      'This house had more than the editor keeps on one floor, so 2 items and 1 wall were left out. The original is kept in Manage → Saved Layouts → History.'
    );
  });

  it('speaks German', async () => {
    await setLanguage('de');
    expect(describeRestore(report())).toBe(
      'Hinzugefügt: 2 gespeicherte Layouts, 1 Wiederherstellungspunkt. Hier wurde nichts ersetzt oder gelöscht.'
    );
    expect(describeContents(summary)).toBe('ein Haus, 3 gespeicherte Layouts, 1 Wiederherstellungspunkt; 1 Teil nicht lesbar');
    expect(shareFailureMessage('too-large')).toBe('Dieser Link ist viel größer als jedes Haus und wurde deshalb nicht geöffnet.');
    expect(TENANT_LABELS.library).toBe('Gespeicherte Layouts');
    expect(KEEP_REFUSAL_TEXT.already).toBe('Diese Version wird schon behalten.');
  });

  it('speaks Turkish, nouns singular after a number', async () => {
    await setLanguage('tr');
    expect(describeRestore(report({ invalid: 2 }))).toBe(
      'Eklenenler: 2 kayıtlı düzen, 1 geri yükleme noktası. Dosyanın 2 bölümü okunamadı ve dışarıda bırakıldı. Burada hiçbir şey değiştirilmedi ya da silinmedi.'
    );
    expect(backupReminderMessage({ lastBackupAt: null } as Parameters<typeof backupReminderMessage>[0], 0, true)).toBe(
      'Evleriniz yalnızca bu tarayıcıda. Tarayıcı verilerini silerse bir yedek dosyası kopyasını saklar. “Ana Ekrana Ekle” evlerinizin silinmesini önler.'
    );
    expect(TENANT_LABELS.main).toBe('Açık ev');
  });
});
