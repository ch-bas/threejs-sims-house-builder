import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG } from './constants';
import { cozyLayout, cozyPromptById, type CozyPrompt } from './cozy-prompts';
import { cozyProgress, cozyWishMet } from './cozy-wishes';
import type { CatalogItem, FurnitureItem, RoomLayout } from './types';

let next = 0;

/** A catalogue item of `type` standing at (x, z). */
function item(type: string, x: number, z: number): FurnitureItem {
  const entry = (FURNITURE_CATALOG as readonly CatalogItem[]).find((candidate) => candidate.type === type);
  if (!entry) throw new Error(`no ${type}`);
  next += 1;
  const { variants: _variants, ...fields } = entry;
  return { ...fields, id: `${type}-${next}`, position: { x, z }, rotation: 0 };
}

function shellWith(prompt: CozyPrompt, items: FurnitureItem[]): RoomLayout {
  const shell = cozyLayout(prompt);
  const ground = shell.floors[0]!;
  return { ...shell, floors: [{ ...ground, items: [...ground.items, ...items] }] };
}

describe('cosy wishes (#1124)', () => {
  it('starts every prompt with nothing ticked', () => {
    for (const id of ['home-office', 'reading-nook', 'studio-for-one', 'garden-nook', 'tiny-bathroom']) {
      const prompt = cozyPromptById(id)!;
      const progress = cozyProgress(cozyLayout(prompt), 'metric');
      expect(progress?.met).toBe(0);
      expect(progress?.allMet).toBe(false);
      expect(progress?.ticks.every((tick) => tick.label.length > 0)).toBe(true);
    }
  });

  it('ticks things as they stand inside the walls', () => {
    const bathroom = cozyPromptById('tiny-bathroom')!;
    const house = shellWith(bathroom, [item('toilet', -0.5, -0.6), item('bathroom-sink', 0.5, -0.7), item('shower', 0.4, 0.4), item('mirror', 0.5, -0.9)]);
    const progress = cozyProgress(house, 'metric');
    expect(progress?.ticks.map((tick) => tick.met)).toEqual([true, true, true, true]);
    expect(progress?.allMet).toBe(true);
    // The same toilet out on the lot is no bathroom.
    const outside = shellWith(bathroom, [item('toilet', 4, 4)]);
    expect(cozyProgress(outside, 'metric')?.met).toBe(0);
  });

  it('asks every group of a wish, and the count of each', () => {
    const studio = cozyPromptById('studio-for-one')!;
    const cook = studio.wishes[1]!;
    expect(cozyWishMet(cook, shellWith(studio, [item('fridge', -2, 1)]))).toBe(false);
    expect(cozyWishMet(cook, shellWith(studio, [item('fridge', -2, 1), item('stove', -1, 1)]))).toBe(true);
    const breakfast = cozyPromptById('breakfast-corner')!;
    const twoSeats = breakfast.wishes[1]!;
    expect(cozyWishMet(twoSeats, shellWith(breakfast, [item('chair', -0.5, 0)]))).toBe(false);
    expect(cozyWishMet(twoSeats, shellWith(breakfast, [item('chair', -0.5, 0), item('chair', 0.5, 0)]))).toBe(true);
  });

  it('reads garden wishes outside the walls only', () => {
    const garden = cozyPromptById('garden-nook')!;
    const inside = shellWith(garden, [item('garden-bench', 0, 0), item('flowerbed', 0.5, 0.5), item('parasol', -0.5, 0)]);
    expect(cozyProgress(inside, 'metric')?.met).toBe(0);
    const outside = shellWith(garden, [item('garden-bench', 0, 3), item('flowerbed', 2, 3), item('parasol', -2, 3)]);
    expect(cozyProgress(outside, 'metric')?.allMet).toBe(true);
  });

  it('reuses the career’s wishes: a desk with its chair, a reading corner', () => {
    const office = cozyPromptById('home-office')!;
    const desk = item('desk', 0, -0.5);
    const lonely = cozyProgress(shellWith(office, [desk]), 'metric');
    expect(lonely?.ticks[0]).toEqual({ label: 'A desk with a chair to work at', met: false });
    const seated = cozyProgress(shellWith(office, [desk, item('office-chair', 0, 0.3)]), 'metric');
    expect(seated?.ticks[0]?.met).toBe(true);
    const nook = cozyPromptById('reading-nook')!;
    const corner = shellWith(nook, [item('armchair', 0, 0), item('bookshelf', 0.8, -0.9), item('floor-lamp', -0.7, 0)]);
    expect(cozyProgress(corner, 'metric')?.ticks[0]?.met).toBe(true);
  });

  it('has no progress for a house with no prompt', () => {
    const { cozy: _cozy, ...free } = cozyLayout(cozyPromptById('guest-room')!);
    expect(cozyProgress(free, 'metric')).toBeNull();
    expect(cozyProgress({ ...free, cozy: { id: 'gone' } }, 'metric')).toBeNull();
  });
});
