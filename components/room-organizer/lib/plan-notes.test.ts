import { describe, expect, it } from 'vitest';
import { makeFloor } from './__testfixtures__/fixtures';
import {
  MAX_NOTE_LENGTH,
  MAX_NOTE_LINES,
  NOTE_LINE_WIDTH,
  cleanNoteText,
  houseNoteCount,
  isPlanNote,
  noteCoordinate,
  noteLines,
  noteTextWidth,
  notesAfterFootprint,
  withNotes,
} from './plan-notes';
import type { PlanNote } from './types';

const note = (id: string, x = 0, z = 0, text = 'check socket height'): PlanNote => ({ id, x, z, text });

describe('plan note text (#1181)', () => {
  it('flattens whitespace, drops control characters and caps the length', () => {
    expect(cleanNoteText('  paint:\n\tsage  ')).toBe('paint: sage');
    expect(cleanNoteText('a\u0007b')).toBe('ab');
    expect(Array.from(cleanNoteText('x'.repeat(500)))).toHaveLength(MAX_NOTE_LENGTH);
    // Never half a surrogate pair at the cut.
    const emoji = cleanNoteText('😀'.repeat(MAX_NOTE_LENGTH + 3));
    expect(Array.from(emoji)).toHaveLength(MAX_NOTE_LENGTH);
    expect(emoji.endsWith('😀')).toBe(true);
  });

  it('knows a stored note', () => {
    expect(isPlanNote(note('n1'))).toBe(true);
    expect(isPlanNote({ ...note('n1'), text: '' })).toBe(false);
    expect(isPlanNote({ ...note('n1'), x: Number.NaN })).toBe(false);
    expect(isPlanNote({ ...note(''), text: 'x' })).toBe(false);
    expect(isPlanNote(null)).toBe(false);
  });

  it('wraps at spaces, keeps short text on one line', () => {
    expect(noteLines('check socket height')).toEqual(['check socket height']);
    const lines = noteLines('move the radiator under the window before the plasterer comes');
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(noteTextWidth(line)).toBeLessThanOrEqual(NOTE_LINE_WIDTH);
    expect(lines.join(' ')).toBe('move the radiator under the window before the plasterer comes');
  });

  it('cuts a word longer than a line, and CJK text (wide, no spaces) by character', () => {
    const long = noteLines('x'.repeat(NOTE_LINE_WIDTH + 4));
    expect(long).toEqual(['x'.repeat(NOTE_LINE_WIDTH), 'xxxx']);
    const cjk = noteLines('检查插座高度'.repeat(4));
    for (const line of cjk) expect(noteTextWidth(line)).toBeLessThanOrEqual(NOTE_LINE_WIDTH);
    expect(noteTextWidth('检')).toBe(2);
    expect(cjk.join('')).toBe('检查插座高度'.repeat(4));
  });

  it('shows at most MAX_NOTE_LINES, the last ending in an ellipsis', () => {
    const lines = noteLines('word '.repeat(80).trim());
    expect(lines).toHaveLength(MAX_NOTE_LINES);
    expect(lines.at(-1)!.endsWith('…')).toBe(true);
    expect(noteTextWidth(lines.at(-1)!)).toBeLessThanOrEqual(NOTE_LINE_WIDTH);
  });
});

describe('plan notes on the storey (#1181)', () => {
  it('brings a note the walls passed back inside, and keeps the list when none moves', () => {
    const notes = [note('in', 1, 1), note('out', 4.5, -3.8)];
    const same = notesAfterFootprint(notes, { width: 10, height: 8 });
    expect(same).toBe(notes);
    const smaller = notesAfterFootprint(notes, { width: 8, height: 6 });
    expect(smaller[0]).toBe(notes[0]);
    expect(smaller[1]).toEqual({ ...notes[1], x: 4, z: -3 });
  });

  it('moves a note out of a corner cut onto the notch wall', () => {
    const moved = notesAfterFootprint([note('n', 4, -3)], { width: 10, height: 8, cutout: { corner: 'ne', width: 3, depth: 2 } });
    const after = moved[0]!;
    expect(after.x === 2 || after.z === -2).toBe(true);
  });

  it('drops the key when the last note goes', () => {
    const floor = withNotes(makeFloor(), [note('n')]);
    expect(floor.notes).toHaveLength(1);
    expect('notes' in withNotes(floor, [])).toBe(false);
  });

  it('keeps anchors to the millimetre and counts the house\'s notes', () => {
    expect(noteCoordinate(1.23456)).toBe(1.235);
    expect(noteCoordinate(-0.0004)).toBe(-0);
    expect(houseNoteCount({ floors: [{ notes: [note('a'), note('b')] }, {}, { notes: [note('c')] }] })).toBe(3);
  });
});
