import { afterEach, describe, expect, it } from 'vitest';
import { typeLockedLevel } from './career/unlocks';
import { challengeLayout, CHALLENGES } from './challenges';
import { FURNITURE_CATALOG } from './constants';
import {
  COZY_PROMPT_LIST,
  cozyHouseName,
  cozyLayout,
  cozyLine,
  cozyName,
  cozyPromptById,
  cozySavedName,
  isUntouchedCozyShell,
  repairCozy,
} from './cozy-prompts';
import { hasCollisions } from './geometry';
import { ENGLISH, setLanguage } from './i18n';
import { houseLabel, shownHouseName } from './i18n/names';
import { parseStoredLayout } from './schema';
import type { CatalogItem, FurnitureItem } from './types';

afterEach(async () => {
  await setLanguage('en');
});

const CATALOG: readonly CatalogItem[] = FURNITURE_CATALOG;
const catalogueTypes = new Set(CATALOG.map((entry) => entry.type));

describe('cosy prompts (#1124)', () => {
  it('offers eight to ten prompts with unique ids, names and lines', () => {
    expect(COZY_PROMPT_LIST.length).toBeGreaterThanOrEqual(8);
    expect(COZY_PROMPT_LIST.length).toBeLessThanOrEqual(10);
    expect(new Set(COZY_PROMPT_LIST.map((prompt) => prompt.id)).size).toBe(COZY_PROMPT_LIST.length);
    expect(new Set(COZY_PROMPT_LIST.map((prompt) => prompt.key)).size).toBe(COZY_PROMPT_LIST.length);
    for (const prompt of COZY_PROMPT_LIST) {
      expect(cozyName(prompt)).toBe(ENGLISH.cozy[`p${prompt.key}Name`]);
      expect(cozyLine(prompt, 'metric')).toContain('m²');
      expect(prompt.wishes.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps each prompt small: a decorating puzzle, not a house', () => {
    for (const prompt of COZY_PROMPT_LIST) expect(prompt.width * prompt.depth).toBeLessThanOrEqual(24);
    // "A home office in 6 m²", "Studio flat for one, 24 m²".
    const office = cozyPromptById('home-office');
    expect(office && office.width * office.depth).toBe(6);
    const studio = cozyPromptById('studio-for-one');
    expect(studio && studio.width * studio.depth).toBe(24);
  });

  it('asks only for catalogue items, each wish with one open from the first career level', () => {
    for (const prompt of COZY_PROMPT_LIST) {
      for (const wish of prompt.wishes) {
        if (wish.kind !== 'things') continue;
        for (const group of wish.needs) {
          for (const type of group) expect(catalogueTypes.has(type), `${prompt.id}: ${type}`).toBe(true);
          // Game mode at level 1 locks the premium tiers: a cosy wish never fails for it.
          expect(group.some((type) => typeLockedLevel(type, 'game', 0) === null), `${prompt.id}: ${group.join(',')}`).toBe(true);
        }
      }
    }
  });

  it('builds a ready shell: the room, its openings on the walls, no budget, no roof, the prompt', () => {
    for (const prompt of COZY_PROMPT_LIST) {
      const shell = cozyLayout(prompt);
      expect(shell.cozy).toEqual({ id: prompt.id });
      expect(shell.budget).toBeUndefined();
      expect(shell.challenge).toBeUndefined();
      expect(shell.roof).toBeUndefined();
      expect(shell.name).toBe(cozySavedName(prompt));
      const items = shell.floors[0]?.items ?? [];
      expect(items.length).toBe(prompt.openings.length);
      expect(items.some((item) => item.type === 'door')).toBe(true);
      for (const item of items) {
        // Within its wall's length, and clear of every other opening.
        const along = Math.abs(item.rotation === 0 || item.rotation === Math.PI ? (item.position?.x ?? 0) : (item.position?.z ?? 0));
        const wallHalf = item.rotation === 0 || item.rotation === Math.PI ? prompt.width / 2 : prompt.depth / 2;
        expect(along + item.width / 2, `${prompt.id}: ${item.id}`).toBeLessThanOrEqual(wallHalf);
        expect(hasCollisions(item, items, prompt.width, prompt.depth), `${prompt.id}: ${item.id}`).toBe(false);
      }
    }
  });

  it('places the catalogue’s own door and window', () => {
    const shell = cozyLayout(COZY_PROMPT_LIST[0]!);
    const pick = (type: string) => CATALOG.find((entry) => entry.type === type && entry.openingStyle === undefined);
    for (const item of shell.floors[0]?.items ?? []) {
      const entry = pick(item.type);
      expect(entry).toBeDefined();
      const { type: _type, category, name, width, depth, height, color, price } = entry!;
      expect({ category, name, width, depth, height, color, price }).toEqual({
        category: item.category,
        name: item.name,
        width: item.width,
        depth: item.depth,
        height: item.height,
        color: item.color,
        price: item.price,
      });
    }
  });

  it('loads through the schema as it was built, partitions included', () => {
    for (const prompt of COZY_PROMPT_LIST) {
      const shell = { ...cozyLayout(prompt), id: 'house-1' };
      const parsed = parseStoredLayout(JSON.parse(JSON.stringify(shell)));
      expect(parsed?.cozy).toEqual({ id: prompt.id });
      expect(parsed?.floors[0]?.interiorWalls?.length ?? 0).toBe(prompt.walls?.length ?? 0);
      expect(parsed && isUntouchedCozyShell(parsed)).toBe(true);
    }
  });

  it('knows a shell nothing was done in', () => {
    const prompt = COZY_PROMPT_LIST[0]!;
    const shell = cozyLayout(prompt);
    expect(isUntouchedCozyShell({ ...shell, id: 'any' })).toBe(true);
    const plant: FurnitureItem = { id: 'p', type: 'plant', category: 'decor', name: 'Plant', width: 0.4, depth: 0.4, height: 1, color: '#2E7D32', icon: '🪴', price: 40, position: { x: 0, z: 0 }, rotation: 0 };
    const floor = shell.floors[0]!;
    expect(isUntouchedCozyShell({ ...shell, floors: [{ ...floor, items: [...floor.items, plant] }] })).toBe(false);
    expect(isUntouchedCozyShell({ ...shell, name: 'Mine' })).toBe(false);
    const { cozy: _cozy, ...free } = shell;
    expect(isUntouchedCozyShell(free)).toBe(false);
  });

  it('repairs the stored field: unknown prompts go, extra keys are dropped', () => {
    const clean = { id: 'reading-nook' };
    expect(repairCozy(clean)).toBe(clean);
    expect(repairCozy({ id: 'reading-nook', extra: 1 })).toEqual({ id: 'reading-nook' });
    expect(repairCozy({ id: 'no-such-prompt' })).toBeUndefined();
    expect(repairCozy({ id: 'constructor' })).toBeUndefined();
    expect(repairCozy('reading-nook')).toBeUndefined();
    expect(repairCozy(null)).toBeUndefined();
    expect(repairCozy([])).toBeUndefined();
  });

  it('drops the prompt from a house played under a challenge brief', () => {
    const brief = challengeLayout(CHALLENGES[0]!, 1);
    const parsed = parseStoredLayout({ ...brief, cozy: { id: 'home-office' } });
    expect(parsed?.challenge?.id).toBe(CHALLENGES[0]!.id);
    expect(parsed?.cozy).toBeUndefined();
    const unknown = parseStoredLayout({ ...cozyLayout(COZY_PROMPT_LIST[0]!), cozy: { id: 'nope' } });
    expect(unknown).not.toBeNull();
    expect(unknown?.cozy).toBeUndefined();
  });

  it('shows a prompt’s house under its name in the language shown, saved in English', async () => {
    const prompt = cozyPromptById('guest-room')!;
    expect(cozyLayout(prompt).name).toBe('Guest room');
    expect(houseLabel('Guest room')).toBe('Guest room');
    await setLanguage('de');
    expect(cozyHouseName('Guest room')).toBe('Gästezimmer');
    const cozy = cozyLayout(prompt).cozy!;
    expect(shownHouseName('Guest room', null, null, cozy)).toBe('Gästezimmer');
    expect(shownHouseName('Guest room (2)', null, null, cozy)).toBe('Gästezimmer (2)');
    // Only a prompt's room: a house the player named so, or a library entry, shows as typed.
    expect(shownHouseName('Guest room')).toBe('Guest room');
    expect(houseLabel('Guest room')).toBe('Guest room');
    expect(cozyHouseName('My guest room')).toBeNull();
  });

  it('says each line in the unit shown', () => {
    const office = cozyPromptById('home-office')!;
    expect(cozyLine(office, 'metric')).toBe('Fit a home office into 6.0 m².');
    expect(cozyLine(office, 'imperial')).toContain('sq ft');
  });
});
