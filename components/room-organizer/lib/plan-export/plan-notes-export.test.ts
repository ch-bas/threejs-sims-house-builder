import { afterEach, describe, expect, it } from 'vitest';
import { drawPlanNotes, hitPlanNote, noteBoxSizePx } from '../../canvas-2d/plan-notes';
import { makeFloor, makeLayout } from '../__testfixtures__/fixtures';
import { setPlanNotesHidden } from '../plan-notes';
import { layoutToDxf } from './dxf';
import { layoutToSvg } from './svg';
import type { PlanNote } from '../types';

const note = (id: string, text: string, x = 1, z = -1): PlanNote => ({ id, x, z, text });

function setup(notes: PlanNote[]) {
  const floor = makeFloor({ notes });
  return { layout: makeLayout({ width: 8, height: 6, floors: [floor] }), floor };
}

afterEach(() => setPlanNotesHidden(false));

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

  it('leaves them out while the switch hides them, and draws nothing for a storey without', () => {
    const { layout, floor } = setup([note('a', 'paint: sage')]);
    setPlanNotesHidden(true);
    expect(layoutToSvg(layout, floor)).not.toContain('plan-note');
    setPlanNotesHidden(false);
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
    setPlanNotesHidden(true);
    expect(layoutToDxf(layout, floor)).not.toContain('\n8\nNOTES\n');
  });
});

describe('plan notes on the canvas (#1181)', () => {
  function recording(): { ctx: CanvasRenderingContext2D; texts: string[] } {
    const texts: string[] = [];
    const ctx = new Proxy(
      {},
      {
        get(_target, key) {
          if (key === 'fillText') return (text: string) => texts.push(text);
          if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
          return () => {};
        },
        set: () => true,
      }
    ) as unknown as CanvasRenderingContext2D;
    return { ctx, texts };
  }

  it('writes the wrapped lines, and none while hidden', () => {
    const { layout, floor } = setup([note('a', 'paint: sage')]);
    const shown = recording();
    drawPlanNotes(shown.ctx, layout, floor, 0, 0, 40);
    expect(shown.texts).toEqual(['paint: sage']);
    setPlanNotesHidden(true);
    const hidden = recording();
    drawPlanNotes(hidden.ctx, layout, floor, 0, 0, 40);
    expect(hidden.texts).toEqual([]);
  });

  it('hits a note within its card, the top-most first, and nothing past it', () => {
    const floor = { notes: [note('under', 'paint: sage', 0, 0), note('over', 'paint: grey', 0.05, 0)] };
    const metresPerPx = 1 / 40;
    expect(hitPlanNote(floor, { x: 0, z: 0 }, metresPerPx)?.id).toBe('over');
    const { width } = noteBoxSizePx(floor.notes[0]!);
    expect(hitPlanNote(floor, { x: (width / 2 + 40) * metresPerPx, z: 0 }, metresPerPx)).toBeNull();
    expect(hitPlanNote(floor, { x: 0, z: 0 }, 0)).toBeNull();
  });
});
