import { describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from './__testfixtures__/fixtures';
import { MAX_NOTE_LENGTH, MAX_NOTES_PER_FLOOR } from './plan-notes';
import { MAX_COORDINATE, parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl } from './share';
import type { PlanNote, RoomLayout } from './types';

const note = (id: string, text = 'paint: sage'): PlanNote => ({ id, x: 1, z: -1, text });
const withNotes = (notes: unknown): RoomLayout => makeLayout({ floors: [{ ...makeFloor(), notes } as unknown as RoomLayout['floors'][number]] });

describe('plan notes in a stored house (#1181)', () => {
  it('loads a house with notes as it was saved', () => {
    const layout = withNotes([note('a'), note('b', 'check socket height')]);
    expect(parseStoredLayout(layout)).toBe(layout);
  });

  it('loads an old save with no notes unchanged', () => {
    const layout = makeLayout();
    expect(parseStoredLayout(layout)).toBe(layout);
    expect(parseStoredLayout(layout)?.floors[0]).not.toHaveProperty('notes');
  });

  it('drops a bad note, never the house', () => {
    const parsed = parseStoredLayout(withNotes([note('a'), { id: 'b', x: 'x', z: 0, text: 'hi' }, note('a', 'again'), { id: 'c', x: 0, z: 0, text: '   ' }, { id: 'd', x: 0, z: 0 }]));
    expect(parsed?.floors[0]!.notes).toEqual([note('a')]);
  });

  it('drops the key when nothing usable is left, or it is not a list', () => {
    expect(parseStoredLayout(withNotes('lots'))?.floors[0]).not.toHaveProperty('notes');
    expect(parseStoredLayout(withNotes([{ nope: true }]))?.floors[0]).not.toHaveProperty('notes');
    expect(parseStoredLayout(withNotes([]))?.floors[0]).not.toHaveProperty('notes');
  });

  it('strips unknown keys, cleans and caps the text, brings the anchor into range and caps the count', () => {
    const parsed = parseStoredLayout(withNotes([{ id: 'a', x: 1e9, z: 0, text: ' two\nlines ', extra: 1 }]));
    expect(parsed?.floors[0]!.notes).toEqual([{ id: 'a', x: MAX_COORDINATE, z: 0, text: 'two lines' }]);
    const long = parseStoredLayout(withNotes([note('a', 'y'.repeat(MAX_NOTE_LENGTH * 3))]));
    expect(long?.floors[0]!.notes![0]!.text).toHaveLength(MAX_NOTE_LENGTH);
    const many = Array.from({ length: MAX_NOTES_PER_FLOOR + 5 }, (_, index) => note(`n${index}`));
    expect(parseStoredLayout(withNotes(many))?.floors[0]!.notes).toHaveLength(MAX_NOTES_PER_FLOOR);
  });

  it('survives a share link', async () => {
    const layout = withNotes([note('a', 'check socket height — 1.2 m'), note('b', '检查插座高度')]);
    const { url } = await encodeShareUrl(layout, 'https://example.com/app');
    const decoded = await decodeShareUrl(new URL(url).hash);
    expect(decoded?.floors[0]!.notes).toEqual(layout.floors[0]!.notes);
  });
});
