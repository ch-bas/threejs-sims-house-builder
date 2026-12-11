import { clampToBuilding, type FootprintBuilding } from './footprint';
import type { FloorLayout, PlanNote, Vec2 } from './types';

/**
 * Text notes on the plan (#1181): "check socket height", "paint: sage". A
 * storey keeps a short list, each anchored at a point inside the walls. Pure:
 * the schema repairs them with these rules, the reducer adds, edits, moves
 * and removes them, and a resize or a corner cut brings one the walls passed
 * back inside. The plan, print, SVG and DXF all wrap a note's text with
 * `noteLines`, so it breaks in the same places everywhere.
 */

/** A storey keeps at most this many notes (share-link size). */
export const MAX_NOTES_PER_FLOOR = 40;
/** A note is at most this many characters. */
export const MAX_NOTE_LENGTH = 120;
/** A wrapped line is at most this wide, in narrow-character widths (a wide CJK character is two). */
export const NOTE_LINE_WIDTH = 26;
/** A note shows at most this many lines; the last one ends in "…" when the text runs on. */
export const MAX_NOTE_LINES = 5;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The text a note keeps: whitespace runs (line breaks included) become one
 * space, the ends are trimmed, control characters go, and it is cut to
 * `MAX_NOTE_LENGTH` characters (whole code points, never half a pair).
 */
export function cleanNoteText(text: string): string {
  // eslint-disable-next-line no-control-regex
  const flat = text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(flat);
  return chars.length > MAX_NOTE_LENGTH ? chars.slice(0, MAX_NOTE_LENGTH).join('').trimEnd() : flat;
}

/** A note as stored: a non-empty id, a finite anchor and text that is already clean and not empty. */
export function isPlanNote(value: unknown): value is PlanNote {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || v.id === '') return false;
  if (!isFiniteNumber(v.x) || !isFiniteNumber(v.z)) return false;
  return typeof v.text === 'string' && v.text !== '';
}

/** How wide a character draws, in narrow widths: 2 for CJK, Hangul, fullwidth forms; 1 otherwise. */
function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  const wide =
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x3fffd);
  return wide ? 2 : 1;
}

/** The text's width in narrow-character widths. */
export function noteTextWidth(text: string): number {
  let width = 0;
  for (const char of text) width += charWidth(char);
  return width;
}

/**
 * The note's text broken into lines of at most `NOTE_LINE_WIDTH`: at spaces
 * where it can, inside a word (or between CJK characters, which have no
 * spaces) where it must. At most `MAX_NOTE_LINES`; text past them ends the
 * last line in "…".
 */
export function noteLines(text: string): string[] {
  const lines: string[] = [];
  let line = '';
  let width = 0;
  const push = (): void => {
    lines.push(line.trimEnd());
    line = '';
    width = 0;
  };
  for (const word of text.split(' ').filter((part) => part !== '')) {
    const wordWidth = noteTextWidth(word);
    const gap = line === '' ? 0 : 1;
    if (width + gap + wordWidth <= NOTE_LINE_WIDTH) {
      line += (gap ? ' ' : '') + word;
      width += gap + wordWidth;
      continue;
    }
    // A word that fits a line of its own starts one; a longer one is cut.
    if (wordWidth <= NOTE_LINE_WIDTH) {
      if (line !== '') push();
      line = word;
      width = wordWidth;
      continue;
    }
    if (line !== '') {
      line += ' ';
      width += 1;
    }
    for (const char of word) {
      const w = charWidth(char);
      if (width + w > NOTE_LINE_WIDTH) push();
      line += char;
      width += w;
    }
  }
  if (line !== '') push();
  if (lines.length <= MAX_NOTE_LINES) return lines;
  const kept = lines.slice(0, MAX_NOTE_LINES);
  let last = Array.from(kept[MAX_NOTE_LINES - 1]!);
  while (last.length > 0 && noteTextWidth(last.join('')) + 1 > NOTE_LINE_WIDTH) last = last.slice(0, -1);
  kept[MAX_NOTE_LINES - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}

/** The note's anchor as a point. */
export function noteAnchor(note: Pick<PlanNote, 'x' | 'z'>): Vec2 {
  return { x: note.x, z: note.z };
}

/**
 * A storey's notes after the footprint changed (a resize or a corner cut):
 * a note the walls passed comes back inside, onto the nearest wall. Returns
 * `notes` itself when none moves.
 */
export function notesAfterFootprint(notes: readonly PlanNote[], to: FootprintBuilding): readonly PlanNote[] {
  let changed = false;
  const next = notes.map((note) => {
    const at = clampToBuilding(to, { x: note.x, z: note.z });
    if (at.x === note.x && at.z === note.z) return note;
    changed = true;
    return { ...note, x: at.x, z: at.z };
  });
  return changed ? next : notes;
}

/** `floor` with `notes`, the key dropped when there are none. */
export function withNotes(floor: FloorLayout, notes: readonly PlanNote[]): FloorLayout {
  if (notes.length > 0) return { ...floor, notes: [...notes] };
  const { notes: _none, ...rest } = floor;
  return rest;
}

/** The notes the plan and the exports draw: none while the switch hides them. */
export function shownNotes(floor: Pick<FloorLayout, 'notes'>): readonly PlanNote[] {
  return notesHidden ? [] : (floor.notes ?? []);
}

/*
 * The Show notes switch (#1181): view state, never part of the house. The
 * note tool's store sets this mirror, as the view store sets the display
 * unit's (`lib/format`), so the plan, the print and the exports read one
 * answer without each caller passing it.
 */
let notesHidden = false;

/** Whether the switch hides the notes now. */
export function planNotesHidden(): boolean {
  return notesHidden;
}

/** Set by the note tool's store only. */
export function setPlanNotesHidden(hidden: boolean): void {
  notesHidden = hidden;
}
