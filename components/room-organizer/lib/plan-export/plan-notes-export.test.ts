import { afterEach, describe, expect, it } from 'vitest';
import { NOTE_MARKER_PX, drawPlanNotes, hitPlanNote, noteBoxSizePx, screenNoteSizing, setPlanNotesPaint } from '../../canvas-2d/plan-notes';
import { makeFloor, makeLayout } from '../__testfixtures__/fixtures';
import { layoutToDxf } from './dxf';
import { layoutToSvg } from './svg';
import type { PlanNote } from '../types';

const note = (id: string, text: string, x = 1, z = -1): PlanNote => ({ id, x, z, text });

function setup(notes: PlanNote[]) {
  const floor = makeFloor({ notes });
  return { layout: makeLayout({ width: 8, height: 6, floors: [floor] }), floor };
}

const hide = (hidden: boolean): void => setPlanNotesPaint({ hidden, picked: null, drag: null });

afterEach(() => hide(false));

describe('plan notes in the SVG (#1181)', () => {
  it('draws each note as a card with its text escaped, one tspan a line', () => {
    const { layout, floor } = setup([note('a', 'paint: <sage> & "white"'), note('b', 'move the radiator under the window before the plasterer comes')]);
    const svg = layoutToSvg(layout, floor);
    expect(svg.split('class="plan-note"').length - 1).toBe(2);
    expect(svg).toContain('paint: &lt;sage&gt; &amp; &quot;white&quot;');
    expect(svg).not.toContain('<sage>');
    const second = svg.slice(svg.lastIndexOf('class="plan-note"'));
    expect(second.slice(0, second.indexOf('</g>')).split('<tspan').length - 1).toBeGreaterThan(1);
  });

  it('keeps them while the screen\'s switch hides them, and draws nothing for a storey without', () => {
    const { layout, floor } = setup([note('a', 'paint: sage')]);
    hide(true);
    expect(layoutToSvg(layout, floor)).toContain('plan-note');
    const plain = setup([]);
    expect(layoutToSvg(plain.layout, plain.floor)).not.toContain('plan-note');
  });
});

describe('plan notes in the DXF (#1181)', () => {
  it('writes every wrapped line as TEXT on the NOTES layer', () => {
    const { layout, floor } = setup([note('a', 'paint: sage'), note('b', 'move the radiator under the window before the plasterer comes')]);
    const dxf = layoutToDxf(layout, floor);
    const texts = dxf.split('\n0\nTEXT\n').slice(1).filter((entity) => entity.startsWith('5\n') && entity.includes('\n8\nNOTES\n'));
    expect(texts.length).toBeGreaterThanOrEqual(3);
    expect(dxf).toContain('\n1\npaint: sage\n');
    hide(true);
    expect(layoutToDxf(layout, floor)).toContain('\n8\nNOTES\n');
  });
});

describe('plan notes on the canvas (#1181)', () => {
  function recording(): { ctx: CanvasRenderingContext2D; texts: string[]; arcs: number[]; fonts: string[] } {
    const texts: string[] = [];
    const arcs: number[] = [];
    const fonts: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get(_target, key) {
          if (key === 'fillText') return (text: string) => texts.push(text);
          if (key === 'arc') return (_x: number, _y: number, radius: number) => arcs.push(radius);
          if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
          return () => {};
        },
        set(_target, key, value) {
          if (key === 'font') fonts.push(String(value));
          return true;
        },
      }
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, texts, arcs, fonts };
  }

  it('writes the wrapped lines; the switch empties the editor\'s plan only, never a print', () => {
    const { layout, floor } = setup([note('a', 'paint: sage')]);
    const shown = recording();
    drawPlanNotes(shown.ctx, layout, floor, 0, 0, 40, true);
    expect(shown.texts).toEqual(['paint: sage']);
    hide(true);
    const hidden = recording();
    drawPlanNotes(hidden.ctx, layout, floor, 0, 0, 40, true);
    expect(hidden.texts).toEqual([]);
    const printed = recording();
    drawPlanNotes(printed.ctx, layout, floor, 0, 0, 40);
    expect(printed.texts).toEqual(['paint: sage']);
    expect(hitPlanNote(floor, { x: 1, z: -1 }, 1 / 40)).toBeNull();
  });

  it('hits a note within its card, the top-most first, and nothing past it', () => {
    const floor = { notes: [note('under', 'paint: sage', 0, 0), note('over', 'paint: grey', 0.05, 0)] };
    const metresPerPx = 1 / 40;
    expect(hitPlanNote(floor, { x: 0, z: 0 }, metresPerPx)?.id).toBe('over');
    const { width } = noteBoxSizePx(floor.notes[0]!, screenNoteSizing(40)!);
    expect(hitPlanNote(floor, { x: (width / 2 + 7) * metresPerPx, z: 0 }, metresPerPx)).toBeNull();
    expect(hitPlanNote(floor, { x: -(width / 2 + 3) * metresPerPx, z: 0 }, metresPerPx)?.id).toBe('under');
    expect(hitPlanNote(floor, { x: 0, z: 0 }, 0)).toBeNull();
  });

  it('scales the editor\'s card with the plan, within a min and max, and keeps the print at the sheet size', () => {
    const { layout, floor } = setup([note('a', 'paint: sage')]);
    const at = (scale: number, onScreen: boolean) => {
      const run = recording();
      drawPlanNotes(run.ctx, layout, floor, 0, 0, scale, onScreen);
      return run;
    };
    expect(at(40, true).fonts).toEqual(['10px Arial']);
    expect(at(400, true).fonts).toEqual(['12px Arial']);
    expect(at(10, false).fonts).toEqual(['11px Arial']);
    expect(at(400, false).fonts).toEqual(['11px Arial']);
  });

  it('draws a marker on a plan too small to read a card, and hits it there', () => {
    const { layout, floor } = setup([note('a', 'paint: sage', 0, 0)]);
    const small = recording();
    expect(drawPlanNotes(small.ctx, layout, floor, 0, 0, 10, true)).toBe(true);
    expect(small.texts).toEqual([]);
    expect(small.arcs).toEqual([NOTE_MARKER_PX]);
    const printed = recording();
    drawPlanNotes(printed.ctx, layout, floor, 0, 0, 10);
    expect(printed.texts).toEqual(['paint: sage']);
    const metresPerPx = 1 / 10;
    expect(hitPlanNote(floor, { x: (NOTE_MARKER_PX + 3) * metresPerPx, z: 0 }, metresPerPx)?.id).toBe('a');
    expect(hitPlanNote(floor, { x: (NOTE_MARKER_PX + 6) * metresPerPx, z: 0 }, metresPerPx)).toBeNull();
    expect(drawPlanNotes(recording().ctx, layout, { notes: [] }, 0, 0, 10, true)).toBe(false);
  });
});
