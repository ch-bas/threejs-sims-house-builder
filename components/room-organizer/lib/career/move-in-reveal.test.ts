import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { ENTRANCE_DOOR_ID } from '../street';
import {
  REVEAL_DAY_END,
  REVEAL_DAY_START,
  arrivalSpot,
  clockText,
  dayPose,
  distanceToFitAcross,
  eventsInOrder,
  frontDoorOf,
  frontDoorPose,
  landedCount,
  recentEvents,
  revealDayProgress,
  revealHour,
  revealPhase,
  revealPlan,
  revealKeyAction,
  revealReasons,
} from './move-in-reveal';
import type { HouseFinding, MoveInEvent, MoveInResult } from './types';

const finding = (kind: string, weight: number, tone: 'good' | 'bad' = weight >= 0 ? 'good' : 'bad'): HouseFinding => ({ kind, tone, weight, params: {} });

const RESULT: MoveInResult = {
  stars: 2,
  score: 64,
  wishes: [
    { id: 'kitchenWithWorktop', met: true },
    { id: 'readingCorner', met: false },
  ],
  findings: [finding('flavour', 0), finding('longWalkToToilet', -8), finding('seatFacesTv', 5), finding('daylight', 12)],
  events: [
    { hour: 12, residentId: 'r0', what: 'ate' },
    { hour: 7.2, residentId: 'r0', what: 'woke' },
    { hour: 22.5, residentId: 'r0', what: 'slept' },
    { hour: 12, residentId: 'r1', what: 'ateStanding' },
  ],
  leftover: 400,
};

describe('the move-in reveal timeline (#1030)', () => {
  it('plays a commission in about 75 s and the quick job in about 30 s', () => {
    const commission = revealPlan(RESULT);
    const quick = revealPlan(RESULT, { quick: true });
    expect(commission.settledMs).toBeGreaterThanOrEqual(60_000);
    expect(commission.settledMs).toBeLessThanOrEqual(90_000);
    expect(quick.settledMs).toBeGreaterThanOrEqual(25_000);
    expect(quick.settledMs).toBeLessThanOrEqual(32_000);
  });

  it('lands the stars one by one after the day, then the reasons', () => {
    const plan = revealPlan(RESULT, { quick: true });
    expect(plan.starMs).toHaveLength(2);
    expect(plan.starMs[0]!).toBeGreaterThan(plan.dayEndMs);
    expect(plan.starMs[1]!).toBeGreaterThan(plan.starMs[0]!);
    expect(plan.reasonMs).toHaveLength(3);
    expect(plan.reasonMs[0]!).toBeGreaterThan(plan.starMs[1]!);
    expect(landedCount(plan.starMs, plan.starMs[0]!)).toBe(1);
    expect(landedCount(plan.starMs, plan.settledMs)).toBe(2);
  });

  it('reduced motion: every star and reason at once, as the day ends', () => {
    const plan = revealPlan({ ...RESULT, stars: 3 }, { reducedMotion: true });
    expect(new Set(plan.starMs)).toEqual(new Set([plan.dayEndMs]));
    expect(new Set(plan.reasonMs)).toEqual(new Set([plan.dayEndMs]));
    expect(plan.settledMs).toBe(plan.dayEndMs);
    expect(landedCount(plan.starMs, plan.dayEndMs)).toBe(3);
  });

  it('runs the clock from 07:00 to 23:00 across the day', () => {
    const plan = revealPlan(RESULT);
    expect(revealHour(plan, 0)).toBe(REVEAL_DAY_START);
    expect(revealHour(plan, plan.dayStartMs)).toBe(REVEAL_DAY_START);
    expect(revealHour(plan, (plan.dayStartMs + plan.dayEndMs) / 2)).toBeCloseTo(15);
    expect(revealHour(plan, plan.dayEndMs + 5000)).toBe(REVEAL_DAY_END);
    expect(revealDayProgress(plan, plan.dayEndMs)).toBe(1);
    expect(revealPhase(plan, 0)).toBe('arriving');
    expect(revealPhase(plan, plan.dayStartMs + 1)).toBe('day');
    expect(revealPhase(plan, plan.dayEndMs)).toBe('rating');
    // The after photo: an afternoon, during the day.
    expect(revealHour(plan, plan.afterPhotoMs)).toBeCloseTo(16, 0);
  });

  it('shows the latest events by the hour, in order', () => {
    const ordered = eventsInOrder(RESULT.events);
    expect(ordered.map((event) => event.what)).toEqual(['woke', 'ate', 'ateStanding', 'slept']);
    expect(recentEvents(ordered, 7)).toEqual([]);
    expect(recentEvents(ordered, 12).map((event) => event.what)).toEqual(['woke', 'ate', 'ateStanding']);
    expect(recentEvents(ordered, 23, 2).map((event) => event.what)).toEqual(['ateStanding', 'slept']);
    const broken: MoveInEvent = { hour: Number.NaN, residentId: 'r0', what: 'woke' };
    expect(eventsInOrder([broken])).toEqual([]);
  });

  it('gives the heaviest reasons, good and bad, flavour last', () => {
    expect(revealReasons(RESULT.findings).map((f) => f.kind)).toEqual(['daylight', 'longWalkToToilet', 'seatFacesTv']);
    expect(revealReasons([])).toEqual([]);
  });

  it('reads a clock', () => {
    expect(clockText(7)).toBe('07:00');
    expect(clockText(15.5)).toBe('15:30');
    expect(clockText(23)).toBe('23:00');
  });
});

describe('the front door (#1030)', () => {
  it('is the front-wall door nearest the middle', () => {
    const layout = makeLayout({
      width: 8,
      height: 6,
      floors: [
        makeFloor({
          items: [
            makeItem({ id: 'd1', type: 'door', position: { x: 3, z: -3 } }),
            makeItem({ id: 'd2', type: 'door', position: { x: -1.5, z: -3 } }),
            makeItem({ id: 'back', type: 'door', position: { x: 0, z: 3 } }),
          ],
        }),
      ],
    });
    expect(frontDoorOf(layout)).toEqual({ x: -1.5, z: -3 });
    expect(arrivalSpot(layout).z).toBeLessThan(-3);
    const pose = frontDoorPose(layout);
    expect(pose.target).toEqual([-1.5, 1.3, -3]);
    // Out on the street side, looking back at the door.
    expect(pose.position[2]).toBeLessThan(-3 - 5);
    expect(pose.position[1]).toBeGreaterThan(pose.target[1]);
  });

  it('is the porch door when the house has a recessed entrance', () => {
    const layout = makeLayout({
      height: 6,
      floors: [makeFloor({ items: [makeItem({ id: ENTRANCE_DOOR_ID, type: 'door', position: { x: 0.5, z: -1.8 } })] })],
    });
    expect(frontDoorOf(layout)).toEqual({ x: 0.5, z: -1.8 });
  });

  it('the day is watched from the street side, above the house', () => {
    const pose = dayPose({ width: 8, height: 6 });
    expect(pose.target).toEqual([0, 0.6, 0]);
    expect(pose.position[2]).toBeLessThan(-3);
    expect(pose.position[1]).toBeGreaterThan(6);
  });

  it('is the middle of the front wall without a door', () => {
    expect(frontDoorOf(makeLayout({ height: 6, floors: [makeFloor()] }))).toEqual({ x: 0, z: -3 });
  });
});

describe('keys during the reveal (review #2, #9)', () => {
  const key = (k: string, mods: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...mods });
  it('skips the day on Escape, then holds the rating', () => {
    expect(revealKeyAction(key('Escape'), { onButton: false, playing: true })).toBe('skip');
    expect(revealKeyAction(key('Escape'), { onButton: true, playing: false })).toBe('block');
  });
  it('lets the card be used and stops the house shortcuts', () => {
    expect(revealKeyAction(key('Tab'), { onButton: false, playing: true })).toBe('pass');
    expect(revealKeyAction(key('Enter'), { onButton: true, playing: false })).toBe('pass');
    expect(revealKeyAction(key(' '), { onButton: true, playing: true })).toBe('pass');
    expect(revealKeyAction(key('Enter'), { onButton: false, playing: true })).toBe('block');
    expect(revealKeyAction(key('z', { ctrlKey: true }), { onButton: true, playing: true })).toBe('block');
    expect(revealKeyAction(key('z', { metaKey: true }), { onButton: false, playing: true })).toBe('block');
    expect(revealKeyAction(key('2'), { onButton: false, playing: true })).toBe('block');
    expect(revealKeyAction(key('['), { onButton: false, playing: true })).toBe('block');
  });
});

describe('the reveal camera on a portrait phone (round 2 nit)', () => {
  const house = makeLayout({ width: 6, height: 5, floors: [makeFloor({ items: [makeItem({ id: 'd', type: 'door', position: { x: 1.6, z: -2.5 } })] })] });
  const back = (pose: { position: readonly number[]; target: readonly number[] }) =>
    Math.hypot(pose.position[0]! - pose.target[0]!, pose.position[1]! - pose.target[1]!, pose.position[2]! - pose.target[2]!);

  it('fits more across a wider view from the same distance', () => {
    expect(distanceToFitAcross(4, 0.46)).toBeGreaterThan(distanceToFitAcross(4, 1.6) * 2);
  });

  it('keeps the desktop pose and stands back far enough on an iPhone 13 in portrait', () => {
    const desktop = frontDoorPose(house, 1440 / 900);
    expect(desktop).toEqual(frontDoorPose(house));
    const phone = frontDoorPose(house, 390 / 664);
    // The whole facade, seen from the door 1.6 m off the middle, fits across the phone's view.
    expect(Math.abs(phone.position[2] - phone.target[2])).toBeGreaterThanOrEqual(distanceToFitAcross(3 + 1.6 + 0.5, 390 / 664) - 1e-9);
    expect(back(phone)).toBeGreaterThan(back(desktop));
    expect(back(phone)).toBeLessThanOrEqual(40 * Math.hypot(1, 0.3, 0.35));
    const dayDesk = dayPose(house, 1440 / 900);
    expect(dayDesk).toEqual(dayPose(house));
    expect(back(dayPose(house, 390 / 664))).toBeGreaterThan(back(dayDesk));
  });
});
