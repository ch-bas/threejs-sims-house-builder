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

describe.each(['de', 'tr', 'id', 'es', 'pt'] as const)('in %s', (lang) => {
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

describe('tiny negative values that round to zero (#1238)', () => {
  it('write zero in English and German alike', async () => {
    expect(formatMetres(-0.001, 2)).toBe('0.00 m');
    expect(formatArea(-0.001)).toBe('0.0 m²');
    expect(formatAmount(-0.4)).toBe('0');
    expect(formatMoney(-0.4)).toBe('$0');
    expect(formatNumber(-0.0001)).toBe('0');
    await setLanguage('de');
    expect(formatMetres(-0.001, 2)).toBe('0,00 m');
    expect(formatArea(-0.001)).toBe('0,0 m²');
    expect(formatAmount(-0.4)).toBe('0');
    expect(formatMoney(-0.4)).toBe('$0');
    expect(formatNumber(-0.0001)).toBe('0');
  });
});

describe('in ja (#1050)', () => {
  it('writes numbers as English does', async () => {
    await setLanguage('ja');
    expect(formatMetres(2, 2)).toBe('2.00 m');
    expect(formatSize(8, 6.25)).toBe('8 m × 6.25 m');
    expect(formatArea(12.46)).toBe('12.5 m²');
    expect(formatAmount(1234567)).toBe('1,234,567');
    expect(formatMoney(1200)).toBe('$1,200');
    expect(formatMoney(1_250_000, { compact: true })).toBe('$1.25M');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(lengthInputValue(2.5, 'metric')).toBe('2.5');
  });

  it('reads a decimal point, grouped thousands and full-width input', async () => {
    await setLanguage('ja');
    expect(parseLength('3.5 m', 'metric')).toBeCloseTo(3.5);
    expect(parseLength('1,250 cm', 'metric')).toBeCloseTo(12.5);
    expect(parseLength('３．５ｍ', 'metric')).toBeCloseTo(3.5);
    expect(parseLength('３８０　ｃｍ', 'metric')).toBeCloseTo(3.8);
    expect(parseLength('１２＇６＂', 'imperial')).toBeCloseTo(12.5 * 0.3048);
  });

  it('writes ages, units, refusals and dates in Japanese', async () => {
    await setLanguage('ja');
    expect(formatAge(1000)).toBe('たった今');
    expect(formatAge(40_000, { seconds: true })).toBe('40 秒前');
    expect(formatAge(3 * 60_000)).toBe('3 分前');
    expect(formatAge(2 * 3_600_000)).toBe('2 時間前');
    expect(formatAge(86_400_000)).toBe('1 日前');
    expect(formatAge(4 * 86_400_000)).toBe('4 日前');
    expect(lengthUnitName('metric')).toBe('メートル');
    expect(lengthRefusal('abc', 'metric')).toBe('「abc」はこの欄で長さとして読み取れません。3.8 m、380 cm、12\' 6" のように入力してください。');
    const at = new Date(2026, 9, 28, 14, 5, 9).getTime();
    expect(formatClock(at, new Date(2026, 10, 2, 9, 0).getTime(), 'ja')).toBe('10月28日 14:05');
    expect(formatClock(at, at, 'ja')).toBe('14:05');
    expect(formatDate(at, 'ja')).toBe('2026/10/28');
    expect(formatDateTime(at, 'ja')).toBe('2026/10/28 14:05:09');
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

describe('dates and numbers in Indonesian, Spanish and Portuguese', () => {
  it('write the language’s dates and a decimal comma', async () => {
    const at = new Date(2026, 9, 28, 14, 5, 9).getTime();
    const now = new Date(2026, 10, 2, 9, 0).getTime();
    expect(formatDate(at, 'id')).toBe('28/10/2026');
    expect(formatDate(at, 'es')).toBe('28/10/2026');
    expect(formatDate(at, 'pt')).toBe('28/10/2026');
    // Indonesian writes the time with a point.
    expect(formatClock(at, at, 'id')).toBe('14.05');
    expect(formatClock(at, now, 'id')).toMatch(/^28 Okt,? 14\.05$/);
    expect(formatClock(at, at, 'es')).toBe('14:05');
    expect(formatClock(at, at, 'pt')).toBe('14:05');
    for (const lang of ['id', 'es', 'pt'] as const) {
      await setLanguage(lang);
      expect(formatNumber(1234.5), lang).toBe('1.234,5');
      expect(formatMoney(25_000), lang).toBe('$25.000');
    }
  });
});

describe('in Hindi', () => {
  it('writes a decimal point, Western digits and the Indian grouping', async () => {
    await setLanguage('hi');
    expect(formatMetres(2, 2)).toBe('2.00 m');
    expect(formatArea(12.5)).toBe('12.5 m²');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(formatNumber(1_234_567.5)).toBe('12,34,567.5');
    expect(formatAmount(25_000)).toBe('25,000');
    expect(formatAmount(100_000)).toBe('1,00,000');
    expect(formatMoney(1_250_000)).toBe('$12,50,000');
    expect(formatMoney(-1200)).toBe('−$1,200');
    expect(parseLength('3.8')).toBe(3.8);
    expect(lengthInputValue(2.5)).toBe('2.5');
  });

  it('writes the date with Western digits', () => {
    const at = new Date(2026, 9, 28, 14, 5, 9).getTime();
    expect(formatDate(at, 'hi')).toBe('28/10/2026');
    expect(formatClock(at, at, 'hi')).toMatch(/^0?2:05\s?(pm|PM|अपराह्न)$/);
    expect(formatDateTime(at, 'hi')).not.toMatch(/[\u0966-\u096F]/);
  });
});

describe('in Chinese (#1049)', () => {
  it('writes a decimal point, groups with commas and counts millions in 万', async () => {
    await setLanguage('zh');
    expect(formatMetres(2, 2)).toBe('2.00 m');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(formatAmount(25_000)).toBe('25,000');
    expect(formatMoney(1200)).toBe('$1,200');
    expect(formatMoney(1_250_000, { compact: true })).toBe('$125万');
    expect(formatMoney(12_000_000, { compact: true })).toBe('$1200万');
    expect(parseLength('3.8')).toBe(3.8);
    expect(lengthUnitName('metric')).toBe('米');
  });

  it('reads lengths as a Chinese input method types them', async () => {
    await setLanguage('zh');
    expect(parseLength('３．８')).toBe(3.8);
    expect(parseLength('3。8 米')).toBe(3.8);
    expect(parseLength('380厘米')).toBeCloseTo(3.8);
    expect(parseLength('１２’６”', 'imperial')).toBeCloseTo(3.81);
    expect(parseLength('12英尺6英寸', 'imperial')).toBeCloseTo(3.81);
    // Only in Chinese: elsewhere these stay refused, as before.
    await setLanguage('en');
    expect(parseLength('3.8米')).toBeNull();
  });

  it('writes ages with no plurals', async () => {
    await setLanguage('zh');
    expect(formatAge(10_000)).toBe('刚刚');
    expect(formatAge(3 * 60_000)).toBe('3 分钟前');
    expect(formatAge(2 * 3_600_000)).toBe('2 小时前');
    expect(formatAge(86_400_000)).toBe('1 天前');
    expect(formatAge(4 * 86_400_000)).toBe('4 天前');
  });

  it('writes dates the mainland way', () => {
    const at = new Date(2026, 9, 28, 14, 5, 9).getTime();
    const now = new Date(2026, 10, 2, 9, 0).getTime();
    expect(formatClock(at, now, 'zh')).toBe('10月28日 14:05');
    expect(formatClock(at, at, 'zh')).toBe('14:05');
    expect(formatDate(at, 'zh')).toBe('2026/10/28');
    expect(formatDateTime(at, 'zh')).toBe('2026/10/28 14:05:09');
  });
});
