import { describe, expect, it } from 'vitest';
import { BLINK_GAP, BLINK_SECONDS, DOZE_PITCH, DOZE_ROLL, SMILE_RISE, blinkAt, blinkCycle, dozeAngles, easeToward, hash01, mouthAt, restingFace, smileAt } from './face-motion';

describe('blinks (#1196)', () => {
  it('shut briefly every few seconds, at irregular gaps, each person on its own beat', () => {
    const dt = 1 / 120;
    for (const seed of [1, 7, 42]) {
      const starts: number[] = [];
      let wasShut = false;
      let shutTime = 0;
      for (let t = 0; t < 120; t += dt) {
        const lid = blinkAt(t, seed);
        expect(lid).toBeGreaterThanOrEqual(0);
        expect(lid).toBeLessThanOrEqual(1);
        const shut = lid > 0.05;
        if (shut) shutTime += dt;
        if (shut && !wasShut) starts.push(t);
        wasShut = shut;
      }
      const gaps = starts.slice(1).map((t, i) => t - starts[i]!);
      expect(gaps.length).toBeGreaterThan(15);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(BLINK_GAP[0] - 0.05);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(BLINK_GAP[1] + 0.05);
      expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBeGreaterThan(5);
      // Open almost all the time.
      expect(shutTime / 120).toBeLessThan(0.06);
    }
    expect(blinkAt(10, 1)).not.toBe(blinkAt(10, 2) + 1);
  });

  it('closes all the way at the middle of a blink', () => {
    let peak = 0;
    for (let t = 0; t < 20; t += BLINK_SECONDS / 50) peak = Math.max(peak, blinkAt(t, 3));
    expect(peak).toBeGreaterThan(0.95);
  });
});

describe('the talking mouth (#1196)', () => {
  it('opens and closes syllable by syllable, with pauses, at different frames from another talker', () => {
    const out = restingFace();
    const a: number[] = [];
    const b: number[] = [];
    for (let t = 0; t < 6; t += 1 / 30) {
      a.push(mouthAt(t, 1, out).jaw);
      b.push(mouthAt(t, 2, out).jaw);
    }
    expect(Math.max(...a)).toBeGreaterThan(0.5);
    expect(Math.min(...a)).toBe(0);
    for (const jaw of a) expect(jaw).toBeLessThanOrEqual(1);
    // Closed for a while at least once (a pause between phrases).
    let run = 0;
    let longest = 0;
    for (const jaw of a) {
      run = jaw < 0.02 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeGreaterThanOrEqual(6);
    // Two talkers' mouths are not in step.
    const differ = a.filter((jaw, i) => Math.abs(jaw - b[i]!) > 0.2).length;
    expect(differ).toBeGreaterThan(20);
  });
});

describe('smiles and easing (#1196)', () => {
  it('rise, hold and fade', () => {
    expect(smileAt(-1, 3)).toBe(0);
    expect(smileAt(0, 3)).toBe(0);
    expect(smileAt(SMILE_RISE, 3)).toBeCloseTo(1);
    expect(smileAt(1.5, 3)).toBeCloseTo(1);
    expect(smileAt(3, 3)).toBe(0);
    expect(smileAt(4, 3)).toBe(0);
  });

  it('eases toward a target without overshoot', () => {
    let value = 0;
    for (let i = 0; i < 30; i++) {
      const next = easeToward(value, 1, 1 / 30, 0.1);
      expect(next).toBeGreaterThan(value);
      expect(next).toBeLessThanOrEqual(1);
      value = next;
    }
    expect(value).toBeGreaterThan(0.99);
    expect(easeToward(0.3, 1, 0.1, 0)).toBe(1);
  });

  it('hashes evenly into [0, 1)', () => {
    let sum = 0;
    for (let n = 0; n < 2000; n++) {
      const h = hash01(5, n);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      sum += h;
    }
    expect(sum / 2000).toBeGreaterThan(0.45);
    expect(sum / 2000).toBeLessThan(0.55);
  });
});

describe('blinkCycle (review of #1196)', () => {
  it('works a person’s blinks out once: the cached cycle blinks exactly as the uncached one', () => {
    for (const seed of [0, 7, 1234]) {
      const cycle = blinkCycle(seed);
      for (let t = 0; t < 400; t += 0.037) expect(blinkAt(t, seed, cycle)).toBe(blinkAt(t, seed));
    }
  });
});

describe('nodding off (#1206 review)', () => {
  it('awake upright, asleep the head forward and to a side of its own, smoothly between', () => {
    const out = { pitch: 1, roll: 1 };
    expect(dozeAngles(0, 3, out).pitch).toBe(0);
    expect(Math.abs(dozeAngles(0, 3, out).roll)).toBe(0);
    expect(dozeAngles(1, 3, out).pitch).toBeCloseTo(DOZE_PITCH);
    expect(Math.abs(dozeAngles(1, 3, out).roll)).toBeCloseTo(DOZE_ROLL);
    const sides = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((seed) => Math.sign(dozeAngles(1, seed, out).roll)));
    expect(sides).toEqual(new Set([-1, 1]));
    let last = 0;
    for (let level = 0.1; level <= 1; level += 0.1) {
      const { pitch } = dozeAngles(level, 3, out);
      expect(pitch).toBeGreaterThan(last);
      last = pitch;
    }
  });
});
