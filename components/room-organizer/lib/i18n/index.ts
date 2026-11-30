/**
 * Translations (#1038): `t('ns.key', params)` with keys checked against the
 * English namespaces. See `core.ts` for how messages are written.
 */
import { type Lang, type MessageParams, type Translation, registerLanguage, translate } from './core';
import { EN } from './en';

export {
  type Lang,
  LANG_NAMES,
  LANG_TAGS,
  LANGS,
  asLang,
  getLanguage,
  htmlLang,
  markDocumentLanguage,
  plainLabel,
  pickLanguage,
  plural,
  setLanguage,
  subscribeLanguage,
} from './core';

type English = typeof EN;

/** Every message id: `namespace.key`. */
export type MessageId = { [N in keyof English]: `${N & string}.${keyof English[N] & string}` }[keyof English];

/** A full translation: every English namespace with every key. */
export type LanguageCatalogue = { readonly [N in keyof English]: Translation<English[N]> };

registerLanguage('en', EN);

/** The message in the current language (English when it has none). */
export function t(id: MessageId, params?: MessageParams): string {
  return translate(id, params);
}

/** For tests and tooling: the English catalogue. */
export const ENGLISH: English = EN;

export type { Lang as Language };
export type LanguageCode = Lang;
