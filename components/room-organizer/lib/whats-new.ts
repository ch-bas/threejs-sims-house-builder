/**
 * The What's new card's content (#931): the newest release's Added lines,
 * written from CHANGELOG.md at build time (`scripts/whats-new.mjs`) and
 * stamped in as a JSON string. Loaded on demand by the card, and importing
 * nothing, so the lines ride in a chunk of their own and the editor's
 * bundle keeps its shape.
 */
export interface WhatsNew {
  version: string;
  items: readonly string[];
  /**
   * Per line, where its "Show me" link may point (#931): markers and issue
   * numbers from the English bullet, mapped to a place by `lib/show-me`.
   * Absent when no line has one.
   */
  hints?: readonly (readonly string[])[];
}

/** Lines the card shows at most, whatever the string holds. */
const MAX_ITEMS = 5;

/** The stamped string as content; null when absent or not the expected shape. */
export function readWhatsNew(raw: string | undefined): WhatsNew | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { version, items, hints } = parsed as { version?: unknown; items?: unknown; hints?: unknown };
  if (typeof version !== 'string' || !Array.isArray(items)) return null;
  // Hints stay with their line, so they are read only when there is one list per line.
  const hintLists = Array.isArray(hints) && hints.length === items.length ? hints : null;
  const lines = items
    .map((item: unknown, index) => ({ item, hints: hintList(hintLists?.[index]) }))
    .filter((line): line is { item: string; hints: string[] } => typeof line.item === 'string' && line.item.trim() !== '')
    .slice(0, MAX_ITEMS);
  if (lines.length === 0) return null;
  const card = { version, items: lines.map((line) => line.item) };
  return lines.some((line) => line.hints.length > 0) ? { ...card, hints: lines.map((line) => line.hints) } : card;
}

/** A line's hints: its strings, nothing else. */
function hintList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((hint): hint is string => typeof hint === 'string' && hint !== '') : [];
}

/** This build's lines; null outside a Next build (tests) or with none. */
export const WHATS_NEW: WhatsNew | null = readWhatsNew(process.env.NEXT_PUBLIC_WHATS_NEW);
