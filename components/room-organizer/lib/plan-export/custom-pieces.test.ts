import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { CUSTOM_FURNITURE_TYPE } from '../custom-furniture';
import { layoutToDxf } from './dxf';
import { layoutToSvg } from './svg';
import type { CustomShape } from '../types';

const NAME = 'Gran’s <sofa> & "chair"';

function planWith(customShape: CustomShape) {
  const floor = makeFloor({
    items: [makeItem({ id: 'mine', type: CUSTOM_FURNITURE_TYPE, name: NAME, icon: '📦', customShape, width: 2.4, depth: 1.6, height: 0.85, position: { x: 0, z: 0 } })],
  });
  return { layout: makeLayout({ floors: [floor] }), floor };
}

describe('the player’s own furniture in the exports (#1110)', () => {
  it('SVG: an L-shape or a cylinder is drawn by its shape, a box as a rectangle, the name escaped', () => {
    for (const shape of ['l-shape', 'cylinder'] as const) {
      const { layout, floor } = planWith(shape);
      const svg = layoutToSvg(layout, floor);
      expect(svg).toMatch(/<polygon class="furniture" points="[^"]+"/);
      expect(svg).toContain('Gran’s &lt;sofa&gt; &amp; &quot;chair&quot;');
      expect(svg).not.toContain('<sofa>');
    }
    const { layout, floor } = planWith('box');
    const svg = layoutToSvg(layout, floor);
    expect(svg).not.toContain('<polygon class="furniture"');
    expect(svg).toContain('<rect class="furniture"');
  });

  it('SVG: the L has six corners', () => {
    const { layout, floor } = planWith('l-shape');
    const points = /<polygon class="furniture" points="([^"]+)"/.exec(layoutToSvg(layout, floor))![1]!;
    expect(points.split(' ')).toHaveLength(6);
  });

  it('DXF: the furniture polyline follows the shape and the label carries the name', () => {
    const vertices = (shape: CustomShape): number => {
      const { layout, floor } = planWith(shape);
      const dxf = layoutToDxf(layout, floor).split('\n').map((line) => line.trim());
      // The FURNITURE polyline's vertex count (group code 90 after its layer).
      const layerAt = dxf.findIndex((line, i) => line === 'FURNITURE' && dxf[i - 1] === '8' && dxf.slice(i, i + 12).includes('90'));
      const countAt = dxf.indexOf('90', layerAt);
      return Number(dxf[countAt + 1]);
    };
    expect(vertices('box')).toBe(4);
    expect(vertices('l-shape')).toBe(6);
    expect(vertices('cylinder')).toBeGreaterThan(16);
    const { layout, floor } = planWith('box');
    // As typed, through the DXF text escape (the curly apostrophe as \U+2019).
    expect(layoutToDxf(layout, floor)).toContain('Gran\\U+2019s <sofa> & "chair"');
  });
});
