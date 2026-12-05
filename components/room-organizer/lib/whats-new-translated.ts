/**
 * The What's new card in other languages (#1047): the lines from
 * `docs/changelog/<lang>.md`, stamped in at build time
 * (`scripts/whats-new.mjs` `translatedWhatsNew`) as one JSON object by
 * language. The card loads this chunk only when the language isn't English.
 */
import { readWhatsNew, type WhatsNew } from './whats-new';

/** The stamped object as content by language; entries not of the expected shape are dropped. */
export function readTranslatedWhatsNew(raw: string | undefined): Readonly<Record<string, WhatsNew>> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
  const cards: Record<string, WhatsNew> = {};
  for (const [lang, card] of Object.entries(parsed)) {
    const content = readWhatsNew(JSON.stringify(card));
    if (content) cards[lang] = content;
  }
  return cards;
}

/**
 * The card for `lang`, when this build has a translation of `english`'s
 * version; null otherwise, and the card shows English. The lines are the
 * English picks, so they keep the English lines' "Show me" hints (#931).
 */
export function translatedFor(cards: Readonly<Record<string, WhatsNew>>, lang: string, english: WhatsNew | null): WhatsNew | null {
  const card = Object.hasOwn(cards, lang) ? cards[lang] : undefined;
  if (!card || !english || card.version !== english.version) return null;
  return english.hints && english.hints.length === card.items.length ? { ...card, hints: english.hints } : card;
}

/** This build's translated cards; none outside a Next build (tests). */
export const WHATS_NEW_TRANSLATED: Readonly<Record<string, WhatsNew>> = readTranslatedWhatsNew(process.env.NEXT_PUBLIC_WHATS_NEW_TRANSLATED);
