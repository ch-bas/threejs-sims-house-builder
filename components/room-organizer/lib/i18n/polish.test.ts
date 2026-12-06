import { afterEach, describe, expect, it } from 'vitest';
import { welcomeTipsById } from '../hud-layout';
import { resetKeyboardLayout } from '../keymap';
import { setLanguage, t } from './index';

const walkTip = (): string => welcomeTipsById(false).find(([id]) => id === 'walk')?.[1].body ?? '';

afterEach(async () => {
  resetKeyboardLayout();
  await setLanguage('en');
});

describe('the walk tip names the walk keys (#1040)', () => {
  it('reads as before in English', () => {
    expect(walkTip()).toBe('Switch to EXPLORE to wander your home with WASD + Shift to sprint.');
  });

  it('names the keys the French way, and no language keeps a literal WASD in the message', async () => {
    await setLanguage('fr');
    expect(walkTip()).toBe('Passez en EXPLORER pour parcourir votre maison avec ZQSD/WASD + Maj pour courir.');
    for (const lang of ['de', 'tr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'] as const) {
      await setLanguage(lang);
      expect(walkTip(), lang).toContain('WASD');
      expect(walkTip(), lang).not.toContain('{keys}');
    }
  }, 30_000);
});

describe('the popover position (#1040)', () => {
  it('keeps the comma in English and uses a semicolon where the decimal mark is a comma', async () => {
    const params = { x: '0.00 m', z: '1.50 m' };
    expect(t('aItem.position', params)).toBe('(0.00 m, 1.50 m)');
    await setLanguage('de');
    expect(t('aItem.position', { x: '0,00 m', z: '1,50 m' })).toBe('(0,00 m; 1,50 m)');
    await setLanguage('tr');
    expect(t('aItem.position', { x: '0,00 m', z: '1,50 m' })).toBe('(0,00 m; 1,50 m)');
    await setLanguage('fr');
    expect(t('aItem.position', { x: '0,00 m', z: '1,50 m' })).toBe('(0,00 m\u00a0; 1,50 m)');
  }, 30_000);
});
