import { noteLines, noteTextWidth } from '../lib/plan-notes';
import type { FloorLayout, PlanNote, RoomLayout, Vec2 } from '../lib/types';

/**
 * Text notes on the plan (#1181): a pale card centred on its anchor, the
 * text wrapped by `noteLines` so it breaks as in the SVG and the DXF. Drawn
 * with the plan itself, after the pinned dimensions, so the blueprint has
 * them too; never on a thumbnail. The note tool's store tells this module
 * which note is picked, where a dragged one is and whether the Show notes
 * switch hides them (`setPlanNotesPaint`). The switch is the screen's only:
 * the editor's own plan leaves the notes out, the print and the exports
 * always carry them.
 */

/** The card's type size and spacing, px. */
export interface NoteSizing {
  font: number;
  line: number;
  pad: number;
  /** A narrow character's width: the hit box's estimate. */
  char: number;
}

/** A print or blueprint: the fixed sheet size. */
const PRINT_SIZING: NoteSizing = { font: 11, line: 14, pad: 5, char: 6 };
/**
 * The editor's plan scales the card with the plan (a quarter metre of type),
 * between the min and max font sizes. Below the minimum a note is only a
 * marker, so a small plan (a phone with a panel open) still shows the house.
 */
const NOTE_TYPE_METRES = 0.25;
export const NOTE_MIN_FONT_PX = 8;
const NOTE_MAX_FONT_PX = 12;
/** The marker drawn in place of a card on a small plan: its radius, px. */
export const NOTE_MARKER_PX = 4;
const NOTE_FILL = '#fef9c3';
const NOTE_EDGE = '#a16207';
const NOTE_INK = '#422006';
const NOTE_PICKED = '#2563eb';

interface NotesPaint {
  /** The Show notes switch is off: the editor's plan draws none. */
  hidden: boolean;
  /** The note the editor has open: drawn in the selection's blue. */
  picked: string | null;
  /** A note being dragged, and where it is now (world metres). */
  drag: { id: string; at: Vec2 } | null;
}

let paint: NotesPaint = { hidden: false, picked: null, drag: null };

/** Set by the note tool's store, which then repaints the plans. */
export function setPlanNotesPaint(next: NotesPaint): void {
  paint = next;
}

/** The editor plan's card at `scale` px per metre, or null for a marker. */
export function screenNoteSizing(scale: number): NoteSizing | null {
  const font = Math.min(NOTE_MAX_FONT_PX, Math.round(scale * NOTE_TYPE_METRES));
  if (!(font >= NOTE_MIN_FONT_PX)) return null;
  return { font, line: Math.round(font * 1.27), pad: Math.round(font * 0.45), char: font * 0.55 };
}

/** The card's size in px, from the estimate the hit test uses. */
export function noteBoxSizePx(note: Pick<PlanNote, 'text'>, sizing: NoteSizing = PRINT_SIZING): { width: number; height: number } {
  const lines = noteLines(note.text);
  const widest = Math.max(1, ...lines.map(noteTextWidth));
  return { width: widest * sizing.char + sizing.pad * 2, height: lines.length * sizing.line + sizing.pad * 2 };
}

/** Where a note is drawn now: a dragged one at the pointer. */
function anchorOf(note: PlanNote): Vec2 {
  return paint.drag?.id === note.id ? paint.drag.at : { x: note.x, z: note.z };
}

/** The notes the editor's plan shows: none while the switch hides them. */
function screenNotes(floor: Pick<FloorLayout, 'notes'>): readonly PlanNote[] {
  return paint.hidden ? [] : (floor.notes ?? []);
}

/**
 * The storey's notes. `onScreen` is the editor's own plan, which the Show
 * notes switch can empty and whose cards follow the plan's scale (a marker
 * when too small to read); a blueprint or print always draws them at the
 * sheet size. Returns whether anything was drawn, so the plan can put the
 * selection back on top.
 */
export function drawPlanNotes(
  ctx: CanvasRenderingContext2D,
  layout: Pick<RoomLayout, 'width' | 'height'>,
  floor: Pick<FloorLayout, 'notes'>,
  offsetX: number,
  offsetY: number,
  scale: number,
  onScreen = false
): boolean {
  const notes = onScreen ? screenNotes(floor) : (floor.notes ?? []);
  if (notes.length === 0) return false;
  const sizing = onScreen ? screenNoteSizing(scale) : PRINT_SIZING;
  ctx.save();
  for (const note of notes) {
    const at = anchorOf(note);
    const cx = offsetX + (at.x + layout.width / 2) * scale;
    const cy = offsetY + (at.z + layout.height / 2) * scale;
    const picked = note.id === paint.picked || note.id === paint.drag?.id;
    ctx.fillStyle = NOTE_FILL;
    ctx.strokeStyle = picked ? NOTE_PICKED : NOTE_EDGE;
    ctx.lineWidth = picked ? 2 : sizing ? 1 : 1.5;
    ctx.beginPath();
    if (!sizing) {
      ctx.arc(cx, cy, NOTE_MARKER_PX, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      continue;
    }
    ctx.font = `${sizing.font}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = noteLines(note.text);
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + sizing.pad * 2;
    const height = lines.length * sizing.line + sizing.pad * 2;
    const top = cy - height / 2;
    ctx.rect(cx - width / 2, top, width, height);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = NOTE_INK;
    lines.forEach((line, index) => ctx.fillText(line, cx, top + sizing.pad + sizing.line * (index + 0.5)));
  }
  ctx.restore();
  return true;
}

/**
 * The note a press at `world` takes, the top-most (last drawn) first: within
 * its card (its marker on a small plan), grown by `slopPx`. `metresPerPx` is
 * the plan's current scale, so the box is the one the plan draws.
 */
export function hitPlanNote(floor: Pick<FloorLayout, 'notes'>, world: Vec2, metresPerPx: number, slopPx = 4): PlanNote | null {
  if (!(metresPerPx > 0)) return null;
  const notes = screenNotes(floor);
  const sizing = screenNoteSizing(1 / metresPerPx);
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const note = notes[i]!;
    const { width, height } = sizing ? noteBoxSizePx(note, sizing) : { width: NOTE_MARKER_PX * 2, height: NOTE_MARKER_PX * 2 };
    const halfW = (width / 2 + slopPx) * metresPerPx;
    const halfD = (height / 2 + slopPx) * metresPerPx;
    if (Math.abs(world.x - note.x) <= halfW && Math.abs(world.z - note.z) <= halfD) return note;
  }
  return null;
}
