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

const NOTE_FONT = '11px Arial';
/** Line height and padding inside the card, px. */
export const NOTE_LINE_PX = 14;
export const NOTE_PAD_PX = 5;
/** A narrow character's width at `NOTE_FONT`, px: the hit box's estimate. */
const NOTE_CHAR_PX = 6;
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

/** The card's size in px, from the estimate the hit test uses. */
export function noteBoxSizePx(note: Pick<PlanNote, 'text'>): { width: number; height: number } {
  const lines = noteLines(note.text);
  const widest = Math.max(1, ...lines.map(noteTextWidth));
  return { width: widest * NOTE_CHAR_PX + NOTE_PAD_PX * 2, height: lines.length * NOTE_LINE_PX + NOTE_PAD_PX * 2 };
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
 * notes switch can empty; a blueprint or print always draws them.
 */
export function drawPlanNotes(
  ctx: CanvasRenderingContext2D,
  layout: Pick<RoomLayout, 'width' | 'height'>,
  floor: Pick<FloorLayout, 'notes'>,
  offsetX: number,
  offsetY: number,
  scale: number,
  onScreen = false
): void {
  const notes = onScreen ? screenNotes(floor) : (floor.notes ?? []);
  if (notes.length === 0) return;
  ctx.save();
  ctx.font = NOTE_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const note of notes) {
    const at = anchorOf(note);
    const cx = offsetX + (at.x + layout.width / 2) * scale;
    const cy = offsetY + (at.z + layout.height / 2) * scale;
    const lines = noteLines(note.text);
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + NOTE_PAD_PX * 2;
    const height = lines.length * NOTE_LINE_PX + NOTE_PAD_PX * 2;
    const left = cx - width / 2;
    const top = cy - height / 2;
    const picked = note.id === paint.picked || note.id === paint.drag?.id;
    ctx.fillStyle = NOTE_FILL;
    ctx.strokeStyle = picked ? NOTE_PICKED : NOTE_EDGE;
    ctx.lineWidth = picked ? 2 : 1;
    ctx.beginPath();
    ctx.rect(left, top, width, height);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = NOTE_INK;
    lines.forEach((line, index) => ctx.fillText(line, cx, top + NOTE_PAD_PX + NOTE_LINE_PX * (index + 0.5)));
  }
  ctx.restore();
}

/**
 * The note a press at `world` takes, the top-most (last drawn) first: within
 * its card, grown by `slopPx`. `metresPerPx` is the plan's current scale.
 */
export function hitPlanNote(floor: Pick<FloorLayout, 'notes'>, world: Vec2, metresPerPx: number, slopPx = 4): PlanNote | null {
  if (!(metresPerPx > 0)) return null;
  const notes = screenNotes(floor);
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const note = notes[i]!;
    const { width, height } = noteBoxSizePx(note);
    const halfW = (width / 2 + slopPx) * metresPerPx;
    const halfD = (height / 2 + slopPx) * metresPerPx;
    if (Math.abs(world.x - note.x) <= halfW && Math.abs(world.z - note.z) <= halfD) return note;
  }
  return null;
}
