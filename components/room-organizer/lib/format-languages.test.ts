import { afterEach, describe, expect, it } from 'vitest';
import {
  formatAge,
  formatAmount,
  formatArea,
  formatClock,
  formatDate,
  formatDateTime,
  formatNumber,
  formatMetres,
  formatMoney,
  formatSize,
  lengthInputValue,
  lengthRefusal,
  lengthUnitName,
  parseLength,
} from './format';
import { setLanguage } from './i18n';

// Numbers, money, lengths and ages per language (#1042). English is covered,
// unchanged, by format.test.ts.

afterEach(async () => {
  await setLanguage('en');
});

describe.each(['de', 'tr'] as const)('in %s', (lang) => {
  it('writes a decimal comma and groups with a point', async () => {
    await setLanguage(lang);
    expect(formatMetres(2, 2)).toBe('2,00 m');
    expect(formatMetres(2.5)).toBe('2,5 m');
    expect(formatMetres(8)).toBe('8 m');
    expect(formatSize(8, 6.25)).toBe('8 m × 6,25 m');
    expect(formatArea(12.46)).toBe('12,5 m²');
    expect(formatAmount(1234567)).toBe('1.234.567');
    expect(formatAmount(-1200)).toBe('-1.200');
    expect(formatAmount(999)).toBe('999');
    expect(formatMoney(1200)).toBe('$1.200');
    expect(formatMoney(-1200)).toBe('−$1.200');
    expect(formatMoney(960, { signed: true })).toBe('+$960');
    expect(lengthInputValue(2.5, 'metric')).toBe('2,5');
    // Feet and inches have no decimal mark to change.
    expect(formatMetres(2.4892, 2, 'imperial')).toBe('8\' 2"');
  });

  it('reads a decimal comma, grouped thousands and still a decimal point', async () => {
    await setLanguage(lang);
    expect(parseLength('3,5 m', 'metric')).toBeCloseTo(3.5);
    expect(parseLength('2,5', 'metric')).toBeCloseTo(2.5);
    expect(parseLength('2.5', 'metric')).toBeCloseTo(2.5);
    expect(parseLength('1.250,5 cm', 'metric')).toBeCloseTo(12.505);
    expect(parseLength('1,000', 'metric')).toBeCloseTo(1);
    expect(parseLength('12,5 ft', 'imperial')).toBeCloseTo(12.5 * 0.3048);
    expect(parseLength('12,5 ft.', 'imperial')).toBeCloseTo(12.5 * 0.3048);
    expect(parseLength('-0,5', 'metric')).toBeCloseTo(-0.5);
    expect(parseLength('1,2,3', 'metric')).toBeNull();
    expect(parseLength('1,5.5', 'metric')).toBeNull();
    expect(parseLength('1.5.5,5', 'metric')).toBeNull();
    // What the field shows, it reads back.
    expect(parseLength(lengthInputValue(3.25, 'metric'), 'metric')).toBeCloseTo(3.25);
  });

  it('says a refusal in the language', async () => {
    await setLanguage(lang);
    expect(lengthRefusal('abc', 'metric')).toContain('3,8 m');
    expect(lengthRefusal('abc', 'metric')).toContain('abc');
    expect(lengthRefusal('abc', 'imperial')).toContain('12,5 ft');
  });
});

describe('ages', () => {
  it('in German', async () => {
    await setLanguage('de');
    expect(formatAge(1000)).toBe('gerade eben');
    expect(formatAge(40_000, { seconds: true })).toBe('vor 40 s');
    expect(formatAge(3 * 60_000)).toBe('vor 3 Min.');
    expect(formatAge(2 * 3_600_000)).toBe('vor 2 Std.');
    expect(formatAge(86_400_000)).toBe('vor 1 Tag');
    expect(formatAge(4 * 86_400_000)).toBe('vor 4 Tagen');
  });

  it('in Turkish', async () => {
    await setLanguage('tr');
    expect(formatAge(1000)).toBe('az önce');
    expect(formatAge(40_000, { seconds: true })).toBe('40 sn önce');
    expect(formatAge(3 * 60_000)).toBe('3 dk önce');
    expect(formatAge(2 * 3_600_000)).toBe('2 sa önce');
    expect(formatAge(86_400_000)).toBe('1 gün önce');
    expect(formatAge(4 * 86_400_000)).toBe('4 gün önce');
  });

  it('in English, as before', () => {
    expect(formatAge(86_400_000)).toBe('1 day ago');
    expect(formatAge(4 * 86_400_000)).toBe('4 days ago');
  });
});

describe('the million, unit names and the clock', () => {
  it('shortens a million per language', async () => {
    expect(formatMoney(1_250_000, { compact: true })).toBe('$1.25M');
    await setLanguage('de');
    expect(formatMoney(1_250_000, { compact: true })).toBe('$1,25 Mio.');
    await setLanguage('tr');
    expect(formatMoney(1_250_000, { compact: true })).toBe('$1,25 Mn');
  });

  it('names the unit', async () => {
    expect(lengthUnitName('metric')).toBe('metres');
    await setLanguage('de');
    expect(lengthUnitName('metric')).toBe('Meter');
    expect(lengthUnitName('imperial')).toBe('Fuß');
    await setLanguage('tr');
    expect(lengthUnitName('metric')).toBe('metre');
  });

  it('writes another day the language’s way', () => {
    const at = new Date(2026, 9, 28, 14, 5).getTime();
    const now = new Date(2026, 10, 2, 9, 0).getTime();
    expect(formatClock(at, now, 'de')).toMatch(/28\. Okt\.?,? 14:05/);
    expect(formatClock(at, now, 'tr')).toMatch(/28 Eki,? 14:05/);
    expect(formatClock(at, at, 'de')).toBe('14:05');
  });
});

describe('dates and plain numbers for the panels', () => {
  it('match toLocaleString in English and follow the language otherwise', async () => {
    const at = new Date(2026, 9, 28, 14, 5, 9).getTime();
    expect(formatDateTime(at)).toBe(new Date(at).toLocaleString());
    expect(formatDate(at)).toBe(new Date(at).toLocaleDateString());
    expect(formatNumber(1234.5)).toBe((1234.5).toLocaleString());
    expect(formatDateTime(at, 'de')).toMatch(/^28\.10\.2026,? 14:05:09$/);
    expect(formatDate(at, 'de')).toBe('28.10.2026');
    expect(formatDate(at, 'tr')).toBe('28.10.2026');
    await setLanguage('de');
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatNumber(-1234567)).toBe('-1.234.567');
    await setLanguage('tr');
    expect(formatNumber(999.125)).toBe('999,125');
  });
});
