import { afterEach, describe, expect, it } from 'vitest';
import { newerSaveQuestion } from '../saved-by';
import { setLanguage, t } from './index';

describe('notices in German and Turkish (#1040)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('keeps the English words', () => {
    expect(t('notices.linkCopied')).toBe('Share link copied to clipboard.');
    expect(t('notices.albumFullBody', { count: 1 })).toBe('Keeping this one removes the oldest photo.');
    expect(t('notices.albumFullBody', { count: 3 })).toBe('Keeping this one removes the 3 oldest photos.');
    expect(t('notices.backupLeftOut', { count: 2 })).toBe(
      '2 saved layouts couldn’t be read and are not in the backup. They stay in this browser.'
    );
    expect(t('notices.replaceTitleTemplate', { template: 'Bedroom' })).toBe('Replace your current house with the Bedroom template?');
  });

  it('says them in German', async () => {
    await setLanguage('de');
    expect(t('notices.linkCopied')).toBe('Teilen-Link in die Zwischenablage kopiert.');
    expect(t('notices.replaceTitleImported', { name: 'Hütte' })).toBe('Dein aktuelles Haus durch das importierte Haus „Hütte“ ersetzen?');
    expect(t('notices.albumFullBody', { count: 3 })).toBe('Wenn du dieses behältst, werden die 3 ältesten Fotos entfernt.');
    expect(newerSaveQuestion('1.40.0', '1.39.0', false).title).toBe(
      'Dieses Haus wurde zuletzt mit Version 1.40.0 gespeichert, die neuer ist als diese (1.39.0).'
    );
  });

  it('says them in Turkish, with no suffix on a name', async () => {
    await setLanguage('tr');
    expect(t('notices.setSaved', { name: 'Okuma köşesi' })).toBe('“Okuma köşesi”, Mobilya Setleri’ne kaydedildi.');
    expect(t('notices.keptTourCopy', { name: 'Kulübe' })).toBe('“Kulübe” adlı evin bir kopyası tutuldu: artık burada kaydediliyor.');
    expect(t('notices.backupLeftOut', { count: 1 })).toBe('1 kayıtlı plan okunamadı ve yedekte yok. Bu tarayıcıda kalıyor.');
    expect(t('notices.updateReload')).toBe('Yeniden yükle');
  });
});
