import { describe, expect, it } from 'vitest';
import { makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { cutoutItems, cutoutsDocument, layoutCutouts } from './cutouts';
import type { PrintScale } from './print-scale';

const sofa = makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, color: '#336699' });
const chair = makeItem({ id: 'chair', name: 'Chair', width: 0.5, depth: 0.5 });
const door = makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.12 });

describe('furniture cut-outs (#1126)', () => {
  it('leaves doors and windows out: they are on the plan', () => {
    expect(cutoutItems([sofa, chair, door]).map((item) => item.id)).toEqual(['sofa', 'chair']);
  });

  it('draws each footprint at the scale, in mm', () => {
    const { pages, tooBig } = layoutCutouts([chair, sofa], 50, { width: 180, height: 230 });
    expect(tooBig).toEqual([]);
    expect(pages).toHaveLength(1);
    const placedSofa = pages[0]!.find((piece) => piece.item.id === 'sofa')!;
    // 2 m at 1:50 is 40 mm; 0.9 m is 18 mm.
    expect(placedSofa.width).toBeCloseTo(40);
    expect(placedSofa.height).toBeCloseTo(18);
    expect(placedSofa.outline.map((point) => [Math.round(point.x), Math.round(point.y)])).toEqual([
      [0, 0],
      [40, 0],
      [40, 18],
      [0, 18],
    ]);
    // Tallest first, side by side with a gap.
    expect(pages[0]!.map((piece) => piece.item.id)).toEqual(['sofa', 'chair']);
    expect(pages[0]![1]!.x).toBeCloseTo(44);
  });

  it('turns a piece a quarter when only that fits, and names one that never fits', () => {
    const long = makeItem({ id: 'long', name: 'Bench', width: 3, depth: 0.4 });
    const huge = makeItem({ id: 'huge', name: 'Pool', width: 6, depth: 6 });
    const { pages, tooBig } = layoutCutouts([long, huge], 20, { width: 100, height: 200 });
    expect(tooBig.map((item) => item.id)).toEqual(['huge']);
    expect(pages[0]![0]).toMatchObject({ turned: true, width: 20, height: 150 });
  });

  it('starts a new page when a page is full', () => {
    const chairs = Array.from({ length: 30 }, (_, index) => makeItem({ id: `c${index}`, width: 1, depth: 1 }));
    // 1 m at 1:20 is 50 mm: three across, two down per 160 × 110 mm page.
    const { pages } = layoutCutouts(chairs, 20, { width: 160, height: 110 });
    expect(pages).toHaveLength(5);
    expect(pages.every((page) => page.length === 6)).toBe(true);
  });

  it('writes a document on the plan paper, escaped, with a check bar', () => {
    const scale: PrintScale = { denominator: 50, orientation: 'landscape', paper: 'A3', fits: true };
    const html = cutoutsDocument(makeLayout({ name: 'A & B' }), [makeItem({ id: 'x', name: '<Chair>', color: 'red"x' })], scale, 'metric');
    expect(html).toContain('@page { size: A3 landscape;');
    expect(html).toContain('Furniture cut-outs: A &amp; B');
    expect(html).toContain('this bar is 1 m at 1:50, 20 mm on paper');
    expect(html).not.toContain('<Chair>');
    expect(html).toContain('fill="#999999"');
    expect(html).toContain('1:50 (A3 landscape)');
  });

  it('shrinks with a plan that doesn’t fit, and checks in feet in imperial', () => {
    const scale: PrintScale = { denominator: 50, orientation: 'portrait', paper: 'A4', fits: false };
    const chair = makeItem({ id: 'c', name: 'Chair', width: 1, depth: 0.5 });
    const html = cutoutsDocument(makeLayout(), [chair], scale, 'imperial', 0.5);
    // Half size: 1:100, so a 1 m wide chair is 10 mm on paper.
    expect(html).toContain('this bar is 5&#39; at 1:100, 0.60 in on paper');
    expect(html).toContain('shrunk to about 1:100');
    expect(html).toContain('points="0,0 10,0 10,5 0,5"');
  });
});
