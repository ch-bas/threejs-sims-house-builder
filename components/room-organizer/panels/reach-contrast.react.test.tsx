// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ColorSwatchPicker } from './color-swatch-picker';

const source = (file: string) => readFileSync(resolve(__dirname, file), 'utf8');

/** WCAG contrast of two opaque sRGB colours. */
function contrast(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]) => {
    const [r = 0, g = 0, bl = 0] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const over = (top: readonly number[], alpha: number, under: readonly number[]) =>
  under.map((v, i) => (top[i] ?? 0) * alpha + v * (1 - alpha));

describe('Colour swatch focus ring (#1146)', () => {
  afterEach(cleanup);

  it('leaves the unselected swatches\' outline to the focus-visible rule', () => {
    render(
      <ColorSwatchPicker variant="glass" value="#000000" swatches={['#000000', '#4A5568']} recent={['#111111']} onChange={() => {}} onCommit={() => {}} />
    );
    for (const name of ['Use colour #4A5568', 'Reuse colour #111111']) {
      const swatch = screen.getByRole('button', { name });
      expect(swatch.style.outline).toBe('');
      expect(swatch.classList.contains('pc-swatch')).toBe(true);
    }
    expect(screen.getByRole('button', { name: 'Use colour #000000' }).style.outline).toContain('solid');
    expect(source('../../../app/globals.css')).toMatch(/\.pc-swatch:focus-visible\s*{[^}]*outline:/);
  });
});

describe('Red text on the dark drawer (#1151)', () => {
  it('uses the demolish ink, never the light-theme reds', () => {
    for (const file of readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
      expect(source(file), file).not.toMatch(/\btext-red-(?:[5-9]00)\b|\bbg-red-50\b/);
    }
    // #FFB3AD on the drawer (rgb 27 34 45), resting and under the hover wash.
    const drawer = [27, 34, 45];
    expect(contrast([255, 179, 173], drawer)).toBeGreaterThanOrEqual(4.5);
    expect(contrast([255, 179, 173], over([228, 82, 72], 0.15, drawer))).toBeGreaterThanOrEqual(4.5);
  });
});
