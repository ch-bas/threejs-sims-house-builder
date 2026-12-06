import { afterEach, describe, expect, it } from 'vitest';
import {
  formatAge,
  formatAmount,
  formatArea,
  formatClock,
  formatDate,
  formatMetres,
  formatMoney,
  formatNumber,
  formatSize,
  formatUnitMoney,
  lengthInputValue,
  lengthRefusal,
  lengthUnitName,
  parseLength,
  usesDecimalComma,
} from './format';
import { setLanguage } from './i18n';

// French numbers, money, lengths and ages (#1048): a decimal comma, a
// no-break space between thousands (#1152: the narrow one, U+202F, drew as
// almost nothing in the display font). English, German and Turkish are
// covered, unchanged, by format.test.ts and format-languages.test.ts.

const NBSP = '\u00a0';
// The narrow no-break space Intl writes, which French input may still carry.
const NNBSP = '\u202f';

afterEach(async () => {
  await setLanguage('en');
});

describe('in French', () => {
  it('writes a decimal comma and groups with a no-break space', async () => {
    await setLanguage('fr');
    expect(usesDecimalComma()).toBe(true);
    expect(formatMetres(2, 2)).toBe('2,00 m');
    expect(formatMetres(2.5)).toBe('2,5 m');
    expect(formatSize(8, 6.25)).toBe('8 m × 6,25 m');
    expect(formatArea(12.46)).toBe('12,5 m²');
    expect(formatAmount(1234567)).toBe(`1${NBSP}234${NBSP}567`);
    expect(formatAmount(-1200)).toBe(`-1${NBSP}200`);
    expect(formatAmount(999)).toBe('999');
    expect(formatMoney(1200)).toBe(`$1${NBSP}200`);
    expect(formatMoney(1_250_000, { compact: true })).toBe('$1,25 M');
    expect(formatNumber(1234.5)).toBe(`1${NBSP}234,5`);
    expect(formatNumber(-1234567)).toBe(`-1${NBSP}234${NBSP}567`);
    expect(lengthInputValue(2.5, 'metric')).toBe('2,5');
    expect(formatMetres(2.4892, 2, 'imperial')).toBe('8\' 2"');
  });

  it('groups where Intl groups French, with a space the display font draws (#1152)', async () => {
    await setLanguage('fr');
    const intl = (value: number) => new Intl.NumberFormat('fr-FR').format(value).replace(/ /g, NBSP);
    expect(formatNumber(1234.5)).toBe(intl(1234.5));
    expect(formatAmount(25000)).toBe(intl(25000));
    for (const text of [formatMoney(25000), formatUnitMoney(1250.75), formatAmount(1234567), formatNumber(-1234.5)]) {
      expect(text, text).not.toContain(NNBSP);
    }
  });

  it('reads a decimal comma, grouped thousands and still a decimal point', async () => {
    await setLanguage('fr');
    expect(parseLength('3,5 m', 'metric')).toBeCloseTo(3.5);
    expect(parseLength('2,5', 'metric')).toBeCloseTo(2.5);
    expect(parseLength('2.5', 'metric')).toBeCloseTo(2.5);
    expect(parseLength('1 250,5 cm', 'metric')).toBeCloseTo(12.505);
    expect(parseLength(`1${NNBSP}250,5 cm`, 'metric')).toBeCloseTo(12.505);
    expect(parseLength('1 250 mm', 'metric')).toBeCloseTo(1.25);
    expect(parseLength('12,5 ft', 'imperial')).toBeCloseTo(12.5 * 0.3048);
    expect(parseLength('6 1/2"', 'imperial')).toBeCloseTo(6.5 * 0.0254);
    expect(parseLength('-0,5', 'metric')).toBeCloseTo(-0.5);
    expect(parseLength('1,2,3', 'metric')).toBeNull();
    expect(parseLength('1,5.5', 'metric')).toBeNull();
    expect(parseLength(lengthInputValue(3.25, 'metric'), 'metric')).toBeCloseTo(3.25);
  });

  it('keeps English reading a space as no group mark', () => {
    expect(parseLength('1 250 cm', 'metric', 'en')).toBeNull();
    expect(parseLength('1 250 cm', 'metric', 'de')).toBeNull();
  });

  it('says ages, units and refusals in French', async () => {
    await setLanguage('fr');
    expect(formatAge(1000)).toBe('à l’instant');
    expect(formatAge(40_000, { seconds: true })).toBe('il y a 40 s');
    expect(formatAge(3 * 60_000)).toBe('il y a 3 min');
    expect(formatAge(2 * 3_600_000)).toBe('il y a 2 h');
    expect(formatAge(86_400_000)).toBe('il y a 1 jour');
    expect(formatAge(4 * 86_400_000)).toBe('il y a 4 jours');
    expect(lengthUnitName('metric')).toBe('mètres');
    expect(lengthUnitName('imperial')).toBe('pieds');
    expect(lengthRefusal('abc', 'metric')).toBe(`«${NNBSP}abc${NNBSP}» n’est pas une longueur lisible par ce champ${NNBSP}: essayez 3,8 m, 380 cm ou 12' 6".`);
  });

  it('writes dates the French way', () => {
    const at = new Date(2026, 9, 28, 14, 5).getTime();
    const now = new Date(2026, 10, 2, 9, 0).getTime();
    expect(formatClock(at, now, 'fr')).toMatch(/28 oct\.?,? 14:05/);
    expect(formatDate(at, 'fr')).toBe('28/10/2026');
  });
});
