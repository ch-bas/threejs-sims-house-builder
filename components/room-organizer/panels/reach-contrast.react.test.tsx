// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { ColorSwatchPicker } from './color-swatch-picker';
import { TouchModeToggle } from './touch-mode-toggle';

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

/** The plotcraft tokens, read from the stylesheet so a token change is tested too. */
const TOKENS = new Map(
  [...source('../plotcraft/tokens.css').matchAll(/(--pc-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', (m[2] ?? '').trim()])
);

/** One colour: `var(--token)`, `#rrggbb` or `rgb(a)(…)`, as [r, g, b, alpha]. */
function colour(value: string): [number, number, number, number] {
  const token = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (token) return colour(TOKENS.get(token[1] ?? '') ?? 'missing');
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const n = parseInt(hex[1] ?? '0', 16);
    return [n >> 16, (n >> 8) & 255, n & 255, 1];
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value.trim());
  if (!rgb) throw new Error(`not a colour: ${value}`);
  const [r = 0, g = 0, b = 0, alpha = 1] = (rgb[1] ?? '').split(/[\s,/]+/).filter(Boolean).map(Number);
  return [r, g, b, alpha];
}

/** A CSS `background` of plain colours, tokens and one-colour gradients, painted over `scene`. */
function paint(background: string, scene: readonly number[]): number[] {
  const layers = [...background.matchAll(/linear-gradient\((rgba?\([^)]+\))|(var\(--[\w-]+\))|^\s*(rgba?\([^)]+\)|#[0-9a-f]{6})\s*$/gi)];
  if (layers.length === 0) throw new Error(`no colour in: ${background}`);
  // CSS lists the top layer first: paint from the last one up.
  return layers.reverse().reduce<number[]>((under, m) => {
    const [r, g, b, alpha] = colour(m[1] ?? m[2] ?? m[3] ?? '');
    return over([r, g, b], alpha, under);
  }, [...scene]);
}

function ink(value: string, bg: readonly number[]): number[] {
  const [r, g, b, alpha] = colour(value);
  return over([r, g, b], alpha, bg);
}

describe('Touch camera buttons (#1145)', () => {
  afterEach(cleanup);

  const renderRail = () => {
    Object.defineProperty(window, 'ontouchstart', { value: null, configurable: true });
    render(
      <EditorViewProvider store={createEditorViewStore(makeViewSettings())}>
        <TouchModeToggle controlsRef={{ current: null }} isReady onFit={() => {}} />
      </EditorViewProvider>
    );
    Reflect.deleteProperty(window, 'ontouchstart');
  };

  it('marks Orbit and Pan pressed by mode, and leaves the actions unmarked', () => {
    renderRail();
    const orbit = screen.getByRole('button', { name: 'Orbit Rotation' });
    const pan = screen.getByRole('button', { name: 'Pan mode' });
    expect([orbit.getAttribute('aria-pressed'), pan.getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    act(() => {
      fireEvent.click(pan);
    });
    expect([orbit.getAttribute('aria-pressed'), pan.getAttribute('aria-pressed')]).toEqual(['false', 'true']);
    expect(screen.getByRole('button', { name: 'Fit' }).hasAttribute('aria-pressed')).toBe(false);
  });

  it('keeps captions at 4.5:1 and icons at 3:1 over white and the sky, active and not', () => {
    renderRail();
    const buttons = [screen.getByRole('button', { name: 'Orbit Rotation' }), screen.getByRole('button', { name: 'Pan mode' })];
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    for (const button of buttons) {
      const caption = button.querySelector('span');
      const icon = button.querySelector('svg');
      if (!caption || !icon) throw new Error('caption or icon missing');
      for (const scene of [[255, 255, 255], [190, 222, 245]]) {
        // As rendered: the button's own background and the caption's and icon's colours.
        const bg = paint(button.style.background, scene);
        const label = `${button.getAttribute('aria-label')} over ${scene.join(',')}`;
        expect(contrast(ink(caption.style.color, bg), bg), label).toBeGreaterThanOrEqual(4.5);
        expect(contrast(ink(icon.style.color, bg), bg), label).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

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
  it('uses the demolish ink, never the light-theme reds or the destructive red', () => {
    for (const file of readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
      // Resting text only: `hover:text-destructive` on a glyph button is an icon state.
      expect(source(file), file).not.toMatch(/(?<![:\w-])(?:text-red-\d00|bg-red-50|text-destructive)\b/);
    }
  });

  it('reaches 4.5:1 on the drawer and its cards, under the wash too', () => {
    const red = TOKENS.get('--pc-demolish-ink') ?? 'missing';
    const wash = /\.pc-danger-wash,[^{]*{\s*background:\s*([^;]+);/.exec(source('../../../app/globals.css'))?.[1] ?? 'missing';
    // The drawer (rgb 23 29 38) and its cards, hsl(215 25% 14%).
    for (const drawer of [[23, 29, 38], [27, 34, 45]]) {
      expect(contrast(ink(red, drawer), drawer)).toBeGreaterThanOrEqual(4.5);
      const washed = paint(wash, drawer);
      expect(contrast(ink(red, washed), washed)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('washes a button on hover only, never static text', () => {
    const css = source('../../../app/globals.css');
    expect(css).toMatch(/button\.pc-danger-ink:hover:not\(:disabled\)/);
    expect(css).not.toMatch(/(?<!button)\.pc-danger-ink:hover/);
  });
});
