/**
 * Translation core (#1038). English ships with the app; German, Turkish and
 * French (#1048), Chinese (#1049), Japanese (#1050), Indonesian, Spanish,
 * Portuguese (Brazil) and Hindi load on demand. Messages live per namespace in `en/<ns>.ts`, with a
 * `de/<ns>.ts` and `tr/<ns>.ts` beside each that must carry the same keys
 * (the type `Translation` and the missing-key test hold them to it).
 *
 * A message is either a string with `{name}` parameters, or a function of
 * its parameters when the grammar needs more than a slot (German cases,
 * Turkish suffixes, plurals through `plural`). Never glue a message from
 * pieces at the call site: give the whole sentence one key.
 *
 * No React here: `t` reads the current language, so non-React code (notices,
 * refusals, labels) translates at the moment it builds its text; React
 * components re-render on a change through `hooks/use-t.ts`.
 */

export type Lang = 'en' | 'de' | 'tr' | 'fr' | 'zh' | 'ja' | 'id' | 'es' | 'pt' | 'hi';
export const LANGS: readonly Lang[] = ['en', 'de', 'tr', 'fr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'];
/** The language's own name, for the picker. */
export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English',
  de: 'Deutsch',
  tr: 'Türkçe',
  fr: 'Français',
  zh: '中文',
  ja: '日本語',
  id: 'Bahasa Indonesia',
  es: 'Español',
  pt: 'Português',
  hi: 'हिन्दी',
};

/**
 * The `lang` attribute for a language. Chinese is Simplified (#1049): `zh-Hans`
 * makes the browser pick Simplified Chinese glyph forms and fonts for the
 * Han characters it shares with Japanese and Traditional Chinese. Portuguese
 * is Brazilian, `pt-BR`. The others are their own code.
 */
export const LANG_TAGS: Readonly<Record<Lang, string>> = { en: 'en', de: 'de', tr: 'tr', fr: 'fr', zh: 'zh-Hans', ja: 'ja', id: 'id', es: 'es', pt: 'pt-BR', hi: 'hi' };

export function htmlLang(lang: Lang): string {
  return LANG_TAGS[lang];
}

/**
 * Languages whose words run longer than English (#1044): German, French,
 * Turkish, Indonesian, Spanish and Portuguese. The page
 * carries `data-long-text` while one shows, and the layout rules that let
 * their labels wrap or widen key on it, so English and Chinese keep theirs.
 */
const LONG_TEXT_LANGS: ReadonlySet<Lang> = new Set<Lang>(['de', 'fr', 'tr', 'id', 'es', 'pt']);

/**
 * A label without its soft hyphens (U+00AD): the break points a word carries
 * for a narrow tile are for the eye; an aria-label or a tooltip gets the
 * plain word (#1044).
 */
export function plainLabel(text: string): string {
  return text.replace(/\u00AD/g, '');
}

/** Mark the page with the shown language: `lang` for screen readers and hyphenation, `data-long-text` for the layout. */
export function markDocumentLanguage(lang: Lang): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = htmlLang(lang);
  if (LONG_TEXT_LANGS.has(lang)) root.setAttribute('data-long-text', '');
  else root.removeAttribute('data-long-text');
}

export type MessageParams = Readonly<Record<string, string | number>>;
export type Message = string | ((params: MessageParams) => string);
export type Namespace = Readonly<Record<string, Message>>;

/** A translation of an English namespace: the same keys, any message form. */
export type Translation<T extends Namespace> = { readonly [K in keyof T]: Message };

type Catalogue = Readonly<Record<string, Namespace>>;

let current: Lang = 'en';
const dictionaries: Partial<Record<Lang, Catalogue>> = {};
const listeners = new Set<() => void>();

/** Register a language's namespaces (`en` at import, `de`/`tr` when loaded). */
export function registerLanguage(lang: Lang, catalogue: Catalogue): void {
  dictionaries[lang] = catalogue;
  if (lang === current) emit();
}

export function getLanguage(): Lang {
  return current;
}

/** Whether `value` is a supported language code. */
export function asLang(value: unknown): Lang | null {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value) ? (value as Lang) : null;
}

/**
 * Old language codes some browsers still send, as the code the app uses:
 * Indonesian's `in` (ISO 639 until 1989, still Java's and old Android's).
 * Mirrored in lib/language-boot's script.
 */
export const LEGACY_LANG_CODES: Readonly<Record<string, Lang>> = { in: 'id' };

/**
 * The best supported language for a list of browser language tags ("de-AT" →
 * de). Every Chinese tag (zh-CN, zh-Hans, zh-TW, zh-HK) opens in Simplified
 * Chinese, the one Chinese the app has; `id-ID` and the legacy `in` open in
 * Indonesian, every Spanish tag in Spanish and every Portuguese tag (pt-PT
 * too) in Brazilian Portuguese; `hi-IN` in Hindi.
 */
export function pickLanguage(tags: readonly string[] | undefined): Lang {
  for (const tag of tags ?? []) {
    const code = tag.toLowerCase().split('-')[0] ?? '';
    const lang = asLang(Object.hasOwn(LEGACY_LANG_CODES, code) ? LEGACY_LANG_CODES[code] : code);
    if (lang) return lang;
  }
  return 'en';
}

const loaders: Readonly<Record<Exclude<Lang, 'en'>, () => Promise<{ default: Catalogue }>>> = {
  de: () => import('./de'),
  tr: () => import('./tr'),
  fr: () => import('./fr'),
  zh: () => import('./zh'),
  ja: () => import('./ja'),
  id: () => import('./id'),
  es: () => import('./es'),
  pt: () => import('./pt'),
  hi: () => import('./hi'),
};

/**
 * Switch the language. English is always loaded; another language loads its
 * dictionary first and keeps English on screen until it arrives. A failed
 * load (offline before it was cached) stays on the language shown.
 */
export async function setLanguage(lang: Lang): Promise<boolean> {
  if (lang !== 'en' && !dictionaries[lang]) {
    try {
      registerLanguage(lang, (await loaders[lang]()).default);
    } catch {
      return false;
    }
  }
  if (current !== lang) {
    current = lang;
    markDocumentLanguage(lang);
    emit();
  }
  return true;
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(): void {
  for (const listener of listeners) listener();
}

function lookup(lang: Lang, ns: string, key: string): Message | undefined {
  const space = dictionaries[lang]?.[ns];
  return space && Object.hasOwn(space, key) ? space[key] : undefined;
}

/** Fill `{name}` slots; a missing parameter stays visible as `{name}`. */
export function fill(text: string, params: MessageParams | undefined): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (slot, name: string) => (Object.hasOwn(params, name) ? String(params[name]) : slot));
}

/**
 * The message `ns.key` in the current language, falling back to English,
 * then to the key itself (a missing key shows, and the test catches it).
 */
export function translate(id: string, params?: MessageParams): string {
  const dot = id.indexOf('.');
  const ns = id.slice(0, dot);
  const key = id.slice(dot + 1);
  const message = lookup(current, ns, key) ?? lookup('en', ns, key);
  if (message === undefined) return id;
  return typeof message === 'function' ? message(params ?? {}) : fill(message, params);
}

/** The plural form for `count` in the current language: `one`, `other`, … (Intl.PluralRules). */
export function plural(count: number, forms: { one?: string; other: string }, lang: Lang = current): string {
  const rule = new Intl.PluralRules(lang).select(count);
  return fill(rule === 'one' && forms.one !== undefined ? forms.one : forms.other, { count });
}
