import { CURRENCY_SYMBOL } from './constants';
import { getLanguage, t, type Lang } from './i18n';

/**
 * The one way the UI writes lengths and ages (#438): a space before the unit,
 * as in "2.00 m", and ages spelled so they can't be read as metres.
 *
 * Lengths (#725): geometry is always metres; only what is shown follows the
 * viewer's unit, `metric` or `imperial` (feet and inches, as in 8' 2").
 *
 * Languages (#1042): numbers follow the shown language (`getLanguage()`, the
 * translation core's own mirror), German and Turkish as `1.234,5`, French
 * as `1 234,5` (a no-break space groups, #1048, #1152), Chinese and Japanese
 * as English writes them (`1,234.5`, #1049, #1050), Hindi with the Indian
 * grouping (`12,34,567.5`, Western digits); English is written
 * exactly as before. Saved data, DXF, CSV and backups never come
 * through here.
 */

/**
 * How each language writes and reads numbers (#1042, #1048–#1050), in one
 * table: a new language adds one row.
 * - `group`: what groups thousands where a comma is the decimal mark (a
 *   point, or French's no-break space); absent, the language writes
 *   a decimal point as English does.
 * - `locales`: the locale dates (and the decimal-point languages' numbers)
 *   are written in; none in English, which keeps the browser's own.
 * - `wideInput`: its input method types full-width digits and marks.
 * - `amounts`: the locale whole amounts (money, counts) group in, where a
 *   decimal-point language groups other than by threes; absent, `en-GB`.
 */
interface LanguageFormat {
  readonly group?: string;
  readonly locales: string[];
  readonly wideInput?: true;
  readonly amounts?: string;
}

const LANGUAGE_FORMATS: Readonly<Record<Lang, LanguageFormat>> = {
  en: { locales: [] },
  de: { group: '.', locales: ['de-DE'] },
  tr: { group: '.', locales: ['tr-TR'] },
  // A no-break space, not the narrow one Intl writes (#1152): the display
  // font draws U+202F at almost nothing, so "25 000" read as "25000".
  fr: { group: '\u00a0', locales: ['fr-FR'] },
  // "10月28日 14:05" and "1,234.5" whatever the browser's locale.
  zh: { locales: ['zh-CN'], wideInput: true },
  ja: { locales: ['ja-JP'], wideInput: true },
  // "1.234,5" as German writes it; dates "28/10/2026", times "14.05".
  id: { group: '.', locales: ['id-ID'] },
  es: { group: '.', locales: ['es-ES'] },
  pt: { group: '.', locales: ['pt-BR'] },
  // Western digits (`nu-latn`, never Devanagari ones) and a decimal point,
  // grouped the Indian way: "12,34,567.5", "$1,00,000"; dates "28/10/2026".
  hi: { locales: ['hi-IN-u-nu-latn'], amounts: 'en-IN' },
};

/** Whether the language writes a decimal comma (and groups with a point, or a space in French). */
export function usesDecimalComma(lang: Lang = getLanguage()): boolean {
  return LANGUAGE_FORMATS[lang].group !== undefined;
}

/** The thousands mark of a decimal-comma language. */
function groupMark(lang: Lang): string {
  return LANGUAGE_FORMATS[lang].group ?? '.';
}

/** The locale a date is written in: the browser's own in English (as ever), else the shown language's. */
function dateLocales(lang: Lang): string[] {
  return LANGUAGE_FORMATS[lang].locales;
}

/** A number as `toFixed`/`String` wrote it ("-2.50"), in the language's decimal mark. */
export function localiseDecimal(text: string, lang: Lang = getLanguage()): string {
  return usesDecimalComma(lang) ? text.replace('.', ',') : text;
}

/** A value that rounds to zero is written without a minus sign (#1238). */
function normaliseZero(value: number): number {
  return value === 0 ? 0 : value;
}

/** A `toFixed` result that rounded to zero drops its minus sign ("-0.00" → "0.00", #1238). */
function normaliseZeroText(text: string): string {
  return /^-0(?:\.0+)?$/.test(text) ? text.slice(1) : text;
}

/** Digits grouped by threes with `separator`: "25000" → "25.000" (or "25 000"). */
function groupDigits(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export type LengthUnit = 'metric' | 'imperial';

export const LENGTH_UNITS: readonly LengthUnit[] = ['metric', 'imperial'];

const METRES_PER_INCH = 0.0254;
const INCHES_PER_FOOT = 12;
const SQ_FEET_PER_SQ_METRE = 1 / (METRES_PER_INCH * INCHES_PER_FOOT) ** 2;

// The unit the editor shows, mirrored here by the view store (#725) so a
// string written far from React (a reducer refusal, the printed plan) follows
// it too. Per browser, never per house; an argument still wins.
let displayUnit: LengthUnit = 'metric';

export function setDisplayUnit(unit: LengthUnit): void {
  displayUnit = unit;
}

export function getDisplayUnit(): LengthUnit {
  return displayUnit;
}

/** A stored unit name, or null for anything else. */
export function asLengthUnit(value: unknown): LengthUnit | null {
  return LENGTH_UNITS.find((unit) => unit === value) ?? null;
}

/**
 * "8' 2"", to the inch; `6"` under a foot. `wholeFeet` rounds to the foot
 * ("27'"), for a rough distance.
 */
function formatFeetAndInches(metres: number, wholeFeet: boolean): string {
  const sign = metres < 0 ? '-' : '';
  const inches = Math.abs(metres) / METRES_PER_INCH;
  if (wholeFeet) {
    const feet = Math.round(inches / INCHES_PER_FOOT);
    return feet === 0 ? `0'` : `${sign}${feet}'`;
  }
  const total = Math.round(inches);
  if (total === 0) return '0"';
  const feet = Math.floor(total / INCHES_PER_FOOT);
  const rest = total - feet * INCHES_PER_FOOT;
  return feet === 0 ? `${sign}${rest}"` : `${sign}${feet}' ${rest}"`;
}

/**
 * "2.00 m". `decimals` omitted prints the number as it is ("8 m", "2.5 m").
 * In feet and inches it is "8' 2"" to the inch whatever `decimals` asks for,
 * which is a metric precision; only `decimals` 0 (a rough distance, like an
 * off-plan marker's) rounds to the foot.
 */
export function formatMetres(value: number, decimals?: number, unit: LengthUnit = displayUnit): string {
  if (unit === 'imperial') return formatFeetAndInches(value, decimals === 0);
  const fixed = value.toFixed(decimals ?? 2);
  const text = decimals === undefined ? String(normaliseZero(Number(fixed))) : normaliseZeroText(fixed);
  return `${localiseDecimal(text)} m`;
}

/** "8 m × 6 m": a footprint or an item's plan size. */
export function formatSize(width: number, depth: number, decimals?: number, unit: LengthUnit = displayUnit): string {
  return `${formatMetres(width, decimals, unit)} × ${formatMetres(depth, decimals, unit)}`;
}

/**
 * A footprint in a narrow readout, the header's Room chip (#939): as
 * `formatSize` in metres, and without the inner spaces in feet and inches
 * (19'8" × 16'5"), so the header stays one row at 1440 px.
 */
export function formatSizeCompact(width: number, depth: number, unit: LengthUnit = displayUnit): string {
  if (unit === 'metric') return formatSize(width, depth, undefined, unit);
  const tight = (metres: number) => formatFeetAndInches(metres, false).replace("' ", "'");
  return `${tight(width)} × ${tight(depth)}`;
}

/** "12.5 m²", or "135 sq ft": an area given in square metres. */
export function formatArea(squareMetres: number, unit: LengthUnit = displayUnit): string {
  if (unit === 'imperial') return `${formatAmount(areaInUnit(squareMetres, unit))} sq ft`;
  return `${localiseDecimal(normaliseZeroText(squareMetres.toFixed(1)))} m²`;
}

/** An area given in square metres, as a number in the unit's area: m² or sq ft. */
export function areaInUnit(squareMetres: number, unit: LengthUnit = displayUnit): number {
  return unit === 'imperial' ? squareMetres * SQ_FEET_PER_SQ_METRE : squareMetres;
}

/** "m²" or "sq ft". */
export function areaUnitSymbol(unit: LengthUnit = displayUnit): string {
  return unit === 'imperial' ? 'sq ft' : 'm²';
}

/** The short name of the unit an input takes: "m" or "ft". */
export function lengthUnitSymbol(unit: LengthUnit = displayUnit): string {
  return unit === 'imperial' ? 'ft' : 'm';
}

/** The unit's name in an input's label: "metres" or "feet". */
export function lengthUnitName(unit: LengthUnit = displayUnit): string {
  return unit === 'imperial' ? t('format.unitNameImperial') : t('format.unitNameMetric');
}

/**
 * What one arrow-key press moves a feet-and-inches field by, in metres: six
 * inches where the metric field steps half a metre, else an inch.
 */
export function imperialStep(metricStep: number): number {
  return (metricStep >= 0.25 ? 6 : 1) * METRES_PER_INCH;
}

/**
 * A length slider's step (#725): the metric step as it is, or whole inches in
 * feet and inches (3" for a step of 10 cm or more, else 1"), so the readout,
 * written to the inch, moves evenly.
 */
export function lengthSliderStep(metricStep: number, unit: LengthUnit = displayUnit): number {
  if (unit === 'metric') return metricStep;
  return (metricStep >= 0.1 ? 3 : 1) * METRES_PER_INCH;
}

/**
 * What a length input shows: "2.5" metres ("2,5" in German and Turkish), or
 * "8' 2"" in feet and inches, which `parseLength` reads back. Compare the text before committing it: the
 * inch rounding must not move an untouched value.
 */
export function lengthInputValue(metres: number, unit: LengthUnit = displayUnit, decimals = 2): string {
  return unit === 'imperial' ? formatFeetAndInches(metres, false) : localiseDecimal(String(Number(metres.toFixed(decimals))));
}

// A number as typed: "3.5", ".5", "6 1/2", "1/2".
const AMOUNT = String.raw`(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d*)?|\.\d+)`;
const FEET_MARK = String.raw`(?:'|ft\.?|foot|feet)`;
const INCH_MARK = String.raw`(?:"|in\.?|inch|inches)`;
const METRIC = new RegExp(String.raw`^${AMOUNT}\s*(m|metres?|meters?|cm|mm)$`);
// 12'6", 12' 6 1/2", 12'-6", 12 ft 6 in; the inch mark after the inches is optional.
const FEET_INCHES = new RegExp(String.raw`^${AMOUNT}\s*${FEET_MARK}\s*(?:-\s*)?(?:${AMOUNT}\s*${INCH_MARK}?)?$`);
const INCHES = new RegExp(String.raw`^${AMOUNT}\s*${INCH_MARK}$`);
const BARE = new RegExp(String.raw`^${AMOUNT}$`);
const METRIC_SCALE: Record<string, number> = { cm: 0.01, mm: 0.001 };
// A comma that groups thousands: a digit before it, exactly three after.
const THOUSANDS_COMMA = /(?<=\d),(?=\d{3}(?!\d))/g;
// The same with a point, as German and Turkish group ("1.250,5").
const THOUSANDS_POINT = /(?<=\d)\.(?=\d{3}(?!\d))/g;
// A space that groups, as French writes it ("1 250,5", any of the three
// spaces): never before a fraction ("6 1/2" keeps its space).
const THOUSANDS_SPACE = /(?<=\d)[ \u00a0\u202f](?=\d{3}(?![\d/]))/g;

/** "6 1/2" → 6.5, "1/2" → 0.5, "3.5" → 3.5; NaN for a zero denominator. */
function amount(text: string): number {
  const [whole, fraction] = text.includes('/') ? (text.includes(' ') ? text.split(/\s+/) : ['0', text]) : [text, undefined];
  if (fraction === undefined) return Number(whole);
  const [top = '', bottom = ''] = fraction.split('/');
  return Number(whole) + (Number(bottom) === 0 ? Number.NaN : Number(top) / Number(bottom));
}

/**
 * Curly and prime quotes as the two marks: ‘ ’ ′ are feet, “ ” ″ and two
 * single quotes (’’, '') are inches.
 */
function normaliseMarks(text: string): string {
  return text.replace(/[‘’′']{2}/g, '"').replace(/[‘’′]/g, "'").replace(/[“”″]/g, '"');
}

/**
 * What a Chinese or Japanese input method types, as ASCII (#1049, #1050):
 * full-width digits, marks and letters ("３．８ｍ") and the ideographic space;
 * in Chinese also the ideographic full stop as the decimal point ("3。8") and
 * the Chinese unit names ("3.8米", "380厘米", "12英尺6英寸"). Only in those
 * two, so other languages read exactly what they read before.
 */
function normaliseFullWidth(text: string, lang: Lang): string {
  if (LANGUAGE_FORMATS[lang].wideInput !== true) return text;
  const narrow = text.replace(/[\uff01-\uff5e]/g, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
  if (lang !== 'zh') return narrow;
  return narrow
    .replace(/。/g, '.')
    .replace(/厘米|公分/g, 'cm')
    .replace(/毫米/g, 'mm')
    .replace(/米/g, 'm')
    .replace(/英尺/g, 'ft')
    .replace(/英寸/g, 'in');
}

/**
 * Commas, or null when one can't be read safely (#725). A comma before
 * exactly three digits groups thousands when there is no decimal point
 * ("1,000 ft", "12,500 cm"); any other single comma is a decimal comma in
 * metres ("3,5 m") and refused in feet, where it would be a guess.
 */
function normaliseCommas(text: string, unit: LengthUnit, lang: Lang): string | null {
  if (!text.includes(',')) return text;
  if (usesDecimalComma(lang)) return normaliseDecimalComma(text);
  const commas = text.split(',').length - 1;
  if (!text.includes('.') && (text.match(THOUSANDS_COMMA)?.length ?? 0) === commas) return text.replace(THOUSANDS_COMMA, '');
  return unit === 'metric' && commas === 1 ? text.replace(',', '.') : null;
}

/**
 * Commas where the language writes a decimal comma (#1042): one comma is the
 * decimal mark in either unit ("3,5 m", "12,5 ft"), and points before it
 * may group thousands ("1.250,5 cm"). More than one comma, or a second
 * decimal point after it, can't be read safely ("12,5 ft." is fine). A point alone stays a decimal point ("2.5").
 */
function normaliseDecimalComma(text: string): string | null {
  const commas = text.split(',').length - 1;
  const comma = text.indexOf(',');
  if (commas !== 1 || /\d\./.test(text.slice(comma + 1))) return null;
  const whole = text.slice(0, comma);
  const grouped = whole.includes('.') ? whole.replace(THOUSANDS_POINT, '') : whole;
  if (grouped.includes('.')) return null;
  return `${grouped}.${text.slice(comma + 1)}`;
}

/**
 * A typed length in metres (#725), or null when it isn't one: `12'6"`,
 * `12' 6"`, `12'-6"`, `12' 6 1/2"`, `6 1/2"`, `12.5 ft`, `12 ft 6 in`,
 * `150"`, `3.5 m`, `350 cm`. A bare number is in the viewer's unit: metres,
 * or feet. A leading minus is kept. Twelve inches or more after feet
 * (`12'13"`) is refused, not carried. In German and Turkish a comma is the
 * decimal mark (#1042): "3,5 m", "1.250,5 cm"; in French too, grouped
 * with a space (#1048): "1 250,5 cm". Full-width input reads as its ASCII
 * form in Chinese and Japanese ("３．５ｍ", #1049, #1050).
 */
export function parseLength(text: string, unit: LengthUnit = displayUnit, lang: Lang = getLanguage()): number | null {
  let marked = normaliseMarks(normaliseFullWidth(text, lang).trim().toLowerCase());
  if (groupMark(lang) !== '.') marked = marked.replace(THOUSANDS_SPACE, '');
  let source = normaliseCommas(marked, unit, lang);
  if (source === null) return null;
  let sign = 1;
  if (source.startsWith('-') || source.startsWith('−')) {
    sign = -1;
    source = source.slice(1).trim();
  }
  const foot = METRES_PER_INCH * INCHES_PER_FOOT;
  let metres: number | null = null;
  let match: RegExpExecArray | null;
  if ((match = METRIC.exec(source))) {
    const [, value = '', name = ''] = match;
    metres = amount(value) * (METRIC_SCALE[name] ?? 1);
  } else if ((match = FEET_INCHES.exec(source))) {
    const [, feet = '', inches] = match;
    const inchCount = inches === undefined ? 0 : amount(inches);
    if (inchCount >= INCHES_PER_FOOT) return null;
    metres = amount(feet) * foot + inchCount * METRES_PER_INCH;
  } else if ((match = INCHES.exec(source))) {
    metres = amount(match[1] ?? '') * METRES_PER_INCH;
  } else if ((match = BARE.exec(source))) {
    metres = amount(match[1] ?? '') * (unit === 'imperial' ? foot : 1);
  }
  return metres !== null && Number.isFinite(metres) ? sign * metres : null;
}

/** Why a typed length was refused, with forms that work in the unit. */
export function lengthRefusal(text: string, unit: LengthUnit = displayUnit): string {
  const shown = text.trim().slice(0, 24);
  return unit === 'imperial' ? t('format.lengthRefusalImperial', { text: shown }) : t('format.lengthRefusalMetric', { text: shown });
}

/**
 * "14:05" today, "28 Oct, 14:05" on another day, in the viewer's time zone
 * and locale; in German, Turkish and Japanese, that language's ("28. Okt.,
 * 14:05", "10月28日 14:05").
 */
export function formatClock(at: number, now: number = Date.now(), lang: Lang = getLanguage()): string {
  const date = new Date(at);
  const time = { hour: '2-digit', minute: '2-digit' } as const;
  const locales = dateLocales(lang);
  return date.toDateString() === new Date(now).toDateString()
    ? date.toLocaleTimeString(locales, time)
    : date.toLocaleString(locales, { day: 'numeric', month: 'short', ...time });
}

/**
 * A date and time, as `Date#toLocaleString()` writes it in English (the
 * browser's own locale, as ever); in German and Turkish that language's
 * ("28.10.2026, 14:05:00"). For panels that showed `toLocaleString()`.
 */
export function formatDateTime(at: number | Date, lang: Lang = getLanguage()): string {
  return new Date(at).toLocaleString(dateLocales(lang));
}

/** A date alone, as `Date#toLocaleDateString()`; per language like `formatDateTime`. */
export function formatDate(at: number | Date, lang: Lang = getLanguage()): string {
  return new Date(at).toLocaleDateString(dateLocales(lang));
}

/**
 * A plain number, as `Number#toLocaleString()` writes it in English (the
 * browser's locale, as ever); "1.234,5" in German and Turkish, "1,234.5" in
 * Japanese (#1050). Money that must group the same everywhere goes through
 * `formatAmount`/`formatMoney`.
 */
export function formatNumber(value: number, lang: Lang = getLanguage()): string {
  // A value that rounds to zero at the three decimals shown has no minus sign (#1238).
  const shown = Number(value.toFixed(3)) === 0 ? 0 : value;
  // Chinese and Japanese write "1,234.5" whatever the browser's locale (#1049, #1050).
  if (lang === 'en') return shown.toLocaleString();
  if (!usesDecimalComma(lang)) return shown.toLocaleString(dateLocales(lang));
  const sign = shown < 0 ? '-' : '';
  const [whole = '0', fraction] = String(Number(Math.abs(shown).toFixed(3))).split('.');
  return `${sign}${groupDigits(whole, groupMark(lang))}${fraction ? `,${fraction}` : ''}`;
}

/**
 * "just now", "40 s ago", "3 min ago", "2 h ago", "4 days ago"; in the shown
 * language ("vor 3 Min.", "3 dk önce", "il y a 3 min", #1042; "3 分前", #1050).
 */
export function formatAge(ms: number, options: { seconds?: boolean } = {}): string {
  const threshold = options.seconds ? 5_000 : 60_000;
  if (ms < threshold) return t('format.justNow');
  if (ms < 60_000) return t('format.secondsAgo', { count: Math.floor(ms / 1000) });
  if (ms < 3_600_000) return t('format.minutesAgo', { count: Math.floor(ms / 60_000) });
  if (ms < 86_400_000) return t('format.hoursAgo', { count: Math.floor(ms / 3_600_000) });
  return t('format.daysAgo', { count: Math.floor(ms / 86_400_000) });
}

/**
 * "25,000": a whole amount, grouped the same way whatever the browser's
 * locale (#609); "25.000" in German and Turkish (#1042), "25 000" in French,
 * "1,00,000" in Hindi.
 */
export function formatAmount(value: number, lang: Lang = getLanguage()): string {
  const whole = normaliseZero(Math.round(value));
  if (!usesDecimalComma(lang)) return whole.toLocaleString(LANGUAGE_FORMATS[lang].amounts ?? 'en-GB');
  const sign = whole < 0 ? '-' : '';
  return `${sign}${groupDigits(String(Math.abs(whole)), groupMark(lang))}`;
}

/**
 * "$1,200", "−$1,200", or with `signed` "+$960". With `compact`, a million
 * and up shortens to "$1.25M", so a big amount fits a narrow readout. The
 * grouping and the million follow the language ("$1.200", "$1,25 Mio.").
 */
export function formatMoney(amount: number, options: { signed?: boolean; compact?: boolean } = {}): string {
  // The sign follows the whole dollars shown, so an amount that rounds to $0 has no minus (#1238).
  const rounded = normaliseZero(Math.sign(amount) * Math.round(Math.abs(amount)));
  const sign = rounded < 0 ? '−' : options.signed ? '+' : '';
  const size = Math.abs(amount);
  const text =
    options.compact && size >= 1_000_000
      ? t('format.millions', { amount: localiseDecimal(String(Number((size / 1_000_000).toFixed(2)))) })
      : formatAmount(size);
  return `${sign}${CURRENCY_SYMBOL}${text}`;
}

/**
 * A day of the year (1..365) as a day and month, "21 Jun" (#1106): no year
 * and no time zone, read off a fixed non-leap year in UTC. English is en-GB.
 */
export function formatDayOfYear(day: number, lang: Lang = getLanguage()): string {
  const clamped = Math.max(1, Math.min(365, Math.round(Number.isFinite(day) ? day : 1)));
  const date = new Date(Date.UTC(2025, 0, clamped));
  const locales = lang === 'en' ? ['en-GB'] : dateLocales(lang);
  return date.toLocaleDateString(locales, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** A solar hour as a clock reads it, "05:42" (#1106); hours past midnight wrap. */
export function formatSolarClock(hour: number): string {
  const minutes = Math.round((((hour % 24) + 24) % 24) * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * A unit price, to the cent where it has cents: "$12", "$12.50", "$1,250.75"
 * ("12,50 $"-style grouping and mark per language, like `formatMoney`).
 */
export function formatUnitMoney(amount: number, lang: Lang = getLanguage()): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const sign = amount < 0 && cents > 0 ? '−' : '';
  const whole = formatAmount(Math.floor(cents / 100), lang);
  const rest = cents % 100;
  return `${sign}${CURRENCY_SYMBOL}${whole}${rest === 0 ? '' : localiseDecimal(`.${String(rest).padStart(2, '0')}`, lang)}`;
}
