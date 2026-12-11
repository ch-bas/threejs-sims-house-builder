import { describe, expect, it } from 'vitest';
import { DEUTERANOPIA_FE_MATRIX, colourDifference, heatRamp, heatRampCss, simulateDeuteranopia, simulateProtanopia, type Rgb } from './colour-vision';

const hex = (value: string): Rgb => ({
  r: parseInt(value.slice(1, 3), 16),
  g: parseInt(value.slice(3, 5), 16),
  b: parseInt(value.slice(5, 7), 16),
});

/** How far apart two colours stay for each viewer. */
function apart(a: Rgb, b: Rgb) {
  return {
    normal: colourDifference(a, b),
    deuteranopia: colourDifference(simulateDeuteranopia(a), simulateDeuteranopia(b)),
    protanopia: colourDifference(simulateProtanopia(a), simulateProtanopia(b)),
  };
}

describe('colour vision simulation (#1182)', () => {
  it('leaves greys and blue-yellow alone and folds red onto green', () => {
    expect(simulateDeuteranopia({ r: 128, g: 128, b: 128 })).toEqual({ r: 128, g: 128, b: 128 });
    expect(simulateDeuteranopia({ r: 255, g: 255, b: 255 })).toEqual({ r: 255, g: 255, b: 255 });
    // The old heat map's ends: pure green and pure red barely differ in hue for a deuteranope.
    const old = apart({ r: 0, g: 200, b: 0 }, { r: 255, g: 0, b: 0 });
    expect(old.deuteranopia).toBeLessThan(old.normal / 3);
  });

  it('keeps the heat map ends and its middle apart for red-green deficiencies', () => {
    const [low, mid, high] = [heatRamp(0), heatRamp(0.5), heatRamp(1)];
    for (const [a, b] of [[low, mid], [mid, high], [low, high]] as const) {
      const d = apart(a, b);
      expect(d.deuteranopia).toBeGreaterThan(30);
      expect(d.protanopia).toBeGreaterThan(30);
    }
  });

  it('ramps blue, yellow, red and clamps', () => {
    expect(heatRamp(0)).toEqual({ r: 37, g: 99, b: 235 });
    expect(heatRamp(0.5)).toEqual({ r: 250, g: 204, b: 21 });
    expect(heatRamp(1)).toEqual({ r: 220, g: 38, b: 38 });
    expect(heatRamp(-2)).toEqual(heatRamp(0));
    expect(heatRamp(9)).toEqual(heatRamp(1));
    expect(heatRamp(Number.NaN)).toEqual(heatRamp(0));
    expect(heatRampCss(1, 0.45)).toBe('rgba(220, 38, 38, 0.45)');
  });

  it('keeps the plan checks’ two states apart', () => {
    // Teal "fine" against amber "check this" (canvas-2d/plan-checks.ts).
    expect(apart(hex('#0d9488'), hex('#d97706')).deuteranopia).toBeGreaterThan(20);
    expect(apart(hex('#0d9488'), hex('#d97706')).protanopia).toBeGreaterThan(20);
  });

  it('gives an feColorMatrix list of twenty numbers', () => {
    expect(DEUTERANOPIA_FE_MATRIX.split(' ')).toHaveLength(20);
  });
});
