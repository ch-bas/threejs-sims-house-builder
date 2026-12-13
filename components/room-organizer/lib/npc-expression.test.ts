import { describe, expect, it } from 'vitest';
import {
  EXPRESSION_FACES,
  EXPRESSIONS,
  boneSmileUnder,
  PLEASED_SECONDS,
  TIRED_ENERGY,
  easeExpressionFace,
  lateNight,
  restingExpressionFace,
  walkerExpression,
} from './npc-expression';

const calm = { hour: 14, energy: 0.8, wants: null, pleasedLeft: 0 };

describe('walkerExpression (#1209)', () => {
  it('is content by day with its needs met', () => {
    expect(walkerExpression(calm)).toBe('content');
  });

  it('is tired late at night or with low energy', () => {
    expect(walkerExpression({ ...calm, hour: 23 })).toBe('tired');
    expect(walkerExpression({ ...calm, hour: 3.5 })).toBe('tired');
    expect(walkerExpression({ ...calm, hour: 6 })).toBe('content');
    expect(walkerExpression({ ...calm, energy: TIRED_ENERGY - 0.01 })).toBe('tired');
  });

  it('is pleased after a meal or a chat, even late', () => {
    expect(walkerExpression({ ...calm, pleasedLeft: PLEASED_SECONDS })).toBe('pleased');
    expect(walkerExpression({ ...calm, hour: 23, pleasedLeft: 1 })).toBe('pleased');
  });

  it('is unhappy when a need presses and nothing meets it, whatever else', () => {
    expect(walkerExpression({ ...calm, wants: 'hunger', pleasedLeft: 5, hour: 23 })).toBe('unhappy');
  });
});

describe('lateNight', () => {
  it('runs from 22:00 to 06:00, and never without an hour', () => {
    expect([21.9, 22, 0, 5.99, 6, 12].map(lateNight)).toEqual([false, true, true, true, false, false]);
    expect(lateNight(Number.NaN)).toBe(false);
    expect(lateNight(-1)).toBe(true);
  });
});

describe('easeExpressionFace', () => {
  it('eases toward the expression, and lands on it', () => {
    const face = restingExpressionFace();
    expect(easeExpressionFace(face, EXPRESSION_FACES.unhappy, 0.1, false)).toBe(true);
    expect(face.frown).toBeGreaterThan(0);
    expect(face.frown).toBeLessThan(EXPRESSION_FACES.unhappy.frown);
    for (let i = 0; i < 200; i++) easeExpressionFace(face, EXPRESSION_FACES.unhappy, 0.1, false);
    expect(face).toEqual(EXPRESSION_FACES.unhappy);
    expect(easeExpressionFace(face, EXPRESSION_FACES.unhappy, 0.1, false)).toBe(false);
  });

  it('under reduced motion shows the expression at once, with no time passing', () => {
    const face = restingExpressionFace();
    expect(easeExpressionFace(face, EXPRESSION_FACES.tired, 0, true)).toBe(true);
    expect(face).toEqual(EXPRESSION_FACES.tired);
  });

  it('every expression but content moves the face, each its own way', () => {
    const keys = EXPRESSIONS.map((expression) => JSON.stringify(EXPRESSION_FACES[expression]));
    expect(new Set(keys).size).toBe(EXPRESSIONS.length);
    expect(EXPRESSION_FACES.content).toEqual({ smile: 0, frown: 0, browsUp: 0, lids: 0, squint: 0 });
  });
});

describe('boneSmileUnder', () => {
  it('lets the bone smile give way as the pleased shape comes in', () => {
    expect(boneSmileUnder(1, 0)).toBe(1);
    expect(boneSmileUnder(1, EXPRESSION_FACES.pleased.smile / 2)).toBeCloseTo(0.5);
    expect(boneSmileUnder(1, EXPRESSION_FACES.pleased.smile)).toBe(0);
    expect(boneSmileUnder(0.6, 5)).toBe(0);
  });
});
