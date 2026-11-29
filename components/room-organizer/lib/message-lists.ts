import { getLanguage, t } from './i18n';

/*
 * Lists and runs of sentences in the language shown (#1040). A message that
 * holds a list gets it joined here, never with a separator written in code:
 * German and Turkish join as English does, Chinese and Japanese with 、 and
 * no space between sentences. "and" and "or" lists go through
 * Intl.ListFormat; English is en-GB, so there is no serial comma.
 */

function locale(): string {
  const lang = getLanguage();
  return lang === 'en' ? 'en-GB' : lang;
}

/** "Sofa, Lamp and Desk". */
export function listAnd(items: readonly string[]): string {
  return new Intl.ListFormat(locale(), { type: 'conjunction' }).format(items);
}

/** "Sofa, Lamp or Desk". */
export function listOr(items: readonly string[]): string {
  return new Intl.ListFormat(locale(), { type: 'disjunction' }).format(items);
}

/** A plain list with no "and": "2 saved layouts, 1 restore point". */
export function listPlain(items: readonly string[]): string {
  return items.join(t('editor.listSeparator'));
}

/** A list whose entries hold commas of their own: "…; …". */
export function listSemicolon(items: readonly string[]): string {
  return items.join(t('editor.listSemicolon'));
}

/** The clauses of one sentence: "Sofa, 2.4 m from the west wall". */
export function listClauses(items: readonly string[]): string {
  return items.join(t('editor.clauseSeparator'));
}

/** Whole sentences one after another. */
export function sentences(items: readonly string[]): string {
  return items.join(t('editor.sentenceSeparator'));
}
