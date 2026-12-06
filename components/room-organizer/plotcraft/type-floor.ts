/**
 * Small caps labels in scripts without capitals (#1148). Hindi, Chinese and
 * Japanese set the floor tokens in tokens.css: no caps tracking (it breaks
 * the headline joining Devanagari letters and spaces Han apart), 10 px
 * text at the least and room for matras. Elsewhere the tokens are unset and
 * each value is exactly the one given, so other languages render unchanged.
 */

/** A font size under 10 px, raised to the floor where one is set. */
export function smallText(px: number): string {
  return `max(${px}px, var(--pc-fs-floor, 0px))`;
}

/**
 * A label in a tile too small for the full floor (the seven-up wall pattern
 * tiles, about 30 px wide): 9 px where a floor is set.
 */
export function crampedText(px: number): string {
  return `max(${px}px, var(--pc-fs-cramped, 0px))`;
}

/** A tight line-height for small labels, opened up where a floor is set. */
export function tightLine(ratio: number): string {
  return `max(${ratio}, var(--pc-lh-floor, 0))`;
}

/** Caps letter-spacing in em, dropped where the script has no capitals. */
export function capsTracking(em: number): string {
  return `var(--pc-tr-uncased, ${em}em)`;
}
