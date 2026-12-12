import { describe, expect, it } from 'vitest';
import {
  IDLE_SEATED_PHONE_CHANCE,
  LOOK_CHANCE,
  PHONE_TALK_CHANCE,
  PHONE_TEXT_CHANCE,
  SEATED_PHONE_CHANCE,
  SEATED_READ_CHANCE,
  type StandingClip,
  seatedClip,
  standingClip,
  clipForUse,
  yawnChance,
} from './walker-activity';

const fixed = (value: number) => () => value;

/** How often each standing clip comes up over an even spread of draws. */
function spread(energy: number, night: boolean): Record<StandingClip, number> {
  const counts: Record<StandingClip, number> = { idle: 0, idleLook: 0, yawn: 0, phoneTalk: 0, phoneText: 0 };
  const n = 10000;
  for (let i = 0; i < n; i++) counts[standingClip(energy, night, fixed((i + 0.5) / n))] += 1 / n;
  return counts;
}

describe('standing at a stop (#1194)', () => {
  it('mostly idles, now and then looks round, calls or texts', () => {
    const rested = spread(1, false);
    expect(rested.idle).toBeGreaterThan(0.45);
    expect(rested.idleLook).toBeCloseTo(LOOK_CHANCE, 2);
    expect(rested.phoneTalk).toBeCloseTo(PHONE_TALK_CHANCE, 2);
    expect(rested.phoneText).toBeCloseTo(PHONE_TEXT_CHANCE, 2);
    expect(rested.yawn).toBeCloseTo(yawnChance(1, false), 2);
  });

  it('yawns more when tired, and more at night', () => {
    expect(yawnChance(0.2, false)).toBeGreaterThan(yawnChance(0.9, false));
    expect(yawnChance(0.9, true)).toBeGreaterThan(yawnChance(0.9, false));
    expect(spread(0.1, true).yawn).toBeGreaterThan(spread(1, false).yawn * 5);
    expect(yawnChance(0, true)).toBeLessThan(0.5);
  });
});

describe('in a seat (#1194)', () => {
  it('eats and works at the desk with the arms on the top', () => {
    expect(seatedClip({ using: 'hunger', watchingTv: false, asleep: false, atTop: true }, fixed(0))).toBe('sitTable');
    // Fun in a seat facing no TV: the computer.
    expect(seatedClip({ using: 'fun', watchingTv: false, asleep: false, atTop: true }, fixed(0))).toBe('sitTable');
  });

  it('keeps the arms off a table that isn’t there: the computer seen from the sofa (review of #1194)', () => {
    expect(seatedClip({ using: 'hunger', watchingTv: false, asleep: false, atTop: false }, fixed(0))).not.toBe('sitTable');
    expect(seatedClip({ using: 'fun', watchingTv: false, asleep: false, atTop: false }, fixed(0))).not.toBe('sitTable');
    expect(seatedClip({ using: 'fun', watchingTv: false, asleep: false, atTop: false }, fixed(0.99))).toBe('sitIdle');
  });

  it('watches TV and sleeps still', () => {
    expect(seatedClip({ using: 'fun', watchingTv: true, asleep: false, atTop: false }, fixed(0))).toBe('sitIdle');
    expect(seatedClip({ using: 'energy', watchingTv: false, asleep: true, atTop: false }, fixed(0))).toBe('sitIdle');
  });

  it('rests on the sofa now and then with the phone, as it does just sitting', () => {
    expect(seatedClip({ using: 'energy', watchingTv: false, asleep: false, atTop: false }, fixed(SEATED_PHONE_CHANCE - 0.01))).toBe('sitPhone');
    expect(seatedClip({ using: 'energy', watchingTv: false, asleep: false, atTop: false }, fixed(SEATED_PHONE_CHANCE + 0.01))).toBe('sitIdle');
    expect(seatedClip({ using: null, watchingTv: false, asleep: false, atTop: false }, fixed(IDLE_SEATED_PHONE_CHANCE - 0.01))).toBe('sitPhone');
    expect(seatedClip({ using: null, watchingTv: false, asleep: false, atTop: false }, fixed(IDLE_SEATED_PHONE_CHANCE + 0.01))).toBe('sitIdle');
  });
});

describe('the newspaper on the sofa (#1205)', () => {
  const on = (seatType: string, using: 'energy' | 'fun' | 'hunger' | null, roll: number) =>
    seatedClip({ using, watchingTv: false, asleep: false, atTop: false, seatType }, fixed(roll));
  it('reads now and then, resting or for fun, on a sofa or an armchair, after the phone', () => {
    const reading = SEATED_PHONE_CHANCE + SEATED_READ_CHANCE / 2;
    for (const seat of ['sofa', 'armchair', 'loveseat', 'recliner']) {
      expect(on(seat, 'energy', reading)).toBe('sitRead');
      expect(on(seat, 'fun', reading)).toBe('sitRead');
      expect(on(seat, 'fun', SEATED_PHONE_CHANCE - 0.01)).toBe('sitPhone');
      expect(on(seat, 'fun', SEATED_PHONE_CHANCE + SEATED_READ_CHANCE + 0.01)).toBe('sitIdle');
    }
  });
  it('never at a table, in a chair or a bed, asleep, in front of the TV, or just sitting', () => {
    const reading = SEATED_PHONE_CHANCE + SEATED_READ_CHANCE / 2;
    for (const seat of ['chair', 'dining-chair', 'bed', 'bench']) expect(on(seat, 'fun', reading)).not.toBe('sitRead');
    expect(on('sofa', 'hunger', reading)).not.toBe('sitRead');
    expect(on('sofa', null, reading)).not.toBe('sitRead');
    expect(seatedClip({ using: 'energy', watchingTv: false, asleep: true, atTop: false, seatType: 'sofa' }, fixed(reading))).toBe('sitIdle');
    expect(seatedClip({ using: 'fun', watchingTv: true, asleep: false, atTop: false, seatType: 'sofa' }, fixed(reading))).toBe('sitIdle');
  });
});

describe('using something standing (#1194)', () => {
  it('cooks at the stove and the oven, reaches into the fridge, washes, takes a book', () => {
    expect(clipForUse('stove', 'hunger')).toBe('work');
    expect(clipForUse('oven-tower', 'hunger')).toBe('work');
    expect(clipForUse('fridge', 'hunger')).toBe('interact');
    expect(clipForUse('bathroom-sink', 'hygiene')).toBe('interact');
    expect(clipForUse('bookshelf', 'fun')).toBe('pickUp');
    expect(clipForUse('tv', 'fun')).toBe('idle');
    expect(clipForUse(null, 'fun')).toBe('idle');
    expect(clipForUse('constructor', 'fun')).toBe('idle');
  });
});
