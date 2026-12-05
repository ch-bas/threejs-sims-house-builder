import { afterEach, describe, expect, it } from 'vitest';
import { commissionLayout, commissionRef, generateCommission } from '../career/commissions';
import { residentLine, residentNames } from '../career/names';
import { quickJobCommission, quickJobLayout } from '../career/quick-job';
import { CHALLENGE_KEYS, challengeNameKey } from '../challenge-keys';
import { CHALLENGES, challengeById, challengeLayout } from '../challenges';
import { houseLabel, shownHouseName } from './names';
import { ENGLISH, setLanguage, type Lang } from './index';
import type { Commission, Resident } from '../career/types';

afterEach(async () => {
  await setLanguage('en');
});

/** A commission for two residents, renamed to `keys` (the brief's own name keys). */
function commissionFor(keys: readonly string[]): Commission {
  for (let seed = 1; seed < 500; seed += 1) {
    const commission = generateCommission(seed, 1);
    if (commission.residents.length !== keys.length) continue;
    const residents: Resident[] = commission.residents.map((resident, index) => ({ ...resident, nameKey: keys[index] ?? resident.nameKey }));
    return { ...commission, residents };
  }
  throw new Error(`no commission with ${keys.length} residents`);
}

describe('career house names (#1022)', () => {
  it('saves English names and shows them unchanged in English', () => {
    const quick = quickJobLayout(quickJobCommission(), 0);
    expect(quick.name).toBe('Quick job');
    expect(shownHouseName(quick.name, quick.commission)).toBe('Quick job');
    const house = commissionLayout(commissionFor(['hana', 'omar']), 0);
    expect(house.name).toBe('House for Hana & Omar');
    expect(shownHouseName(house.name, house.commission)).toBe('House for Hana & Omar');
    expect(houseLabel('House for Hana & Omar (2)')).toBe('House for Hana & Omar (2)');
  });

  it('names the clients alike on the brief card and the house in German', async () => {
    await setLanguage('de');
    const commission = commissionFor(['hana', 'omar']);
    const house = commissionLayout(commission, 0);
    // Saved data stays English.
    expect(house.name).toBe('House for Hana & Omar');
    const shown = shownHouseName(house.name, house.commission);
    expect(shown).toBe('Haus für Hanna & Omar');
    expect(residentNames(commission.residents)).toBe('Hanna und Omar');
    expect(residentLine(commission.residents[0] as Resident)).toMatch(/^Hanna, /);
    // A name known only by itself (a library entry, a restore point) reads the same.
    expect(houseLabel(house.name)).toBe(shown);
    expect(houseLabel('House for Hana & Omar (2)')).toBe('Haus für Hanna & Omar (2)');
    expect(houseLabel('House for Ben & family')).toBe('Haus für Ben & Familie');
  });

  it('shows a family house from its brief', async () => {
    await setLanguage('de');
    const pair = commissionFor(['hana', 'omar']);
    const family: Commission = { ...pair, residents: [...pair.residents, { ...(pair.residents[0] as Resident), id: 'r2', nameKey: 'leo' }] };
    const house = commissionLayout(family, 0);
    expect(house.name).toBe('House for Hana & family');
    expect(shownHouseName(house.name, house.commission)).toBe('Haus für Hanna & Familie');
  });

  it('keeps a renamed house as the player typed it', async () => {
    await setLanguage('de');
    const house = commissionLayout(commissionFor(['hana', 'omar']), 0);
    for (const name of ['Hanas Loft', 'House for Hana', 'House for Hana & Omar!', 'House for Bob & Ann', 'quick job']) {
      expect(shownHouseName(name, house.commission), name).toBe(name);
      expect(houseLabel(name), name).toBe(name);
    }
    const quick = quickJobLayout(quickJobCommission(), 0);
    expect(shownHouseName('Mein erstes Haus', quick.commission)).toBe('Mein erstes Haus');
    // The defaults still translate, with or without a brief.
    expect(shownHouseName('My Home', house.commission)).toBe('Mein Zuhause');
    expect(shownHouseName('Untitled', null)).toBe('Unbenannt');
  });

  it('reads the brief, not the name, for a commission house', async () => {
    await setLanguage('de');
    // A name key this version doesn't know shows as the key itself, on the card and on the house alike.
    const ref = commissionRef(commissionFor(['kai', 'omar']), 0);
    expect(shownHouseName('House for kai & Omar', ref)).toBe('Haus für kai & Omar');
    expect(houseLabel('House for kai & Omar')).toBe('House for kai & Omar');
  });

  it.each<[Lang, string, string]>([
    ['de', 'Schneller Auftrag', 'Haus für Hanna & Omar'],
    ['tr', 'Hızlı iş', 'Hande & Ömer için ev'],
    ['fr', 'Mission rapide', 'Maison pour Hélène & Omar'],
    ['zh', '快速任务', '晓梅和文博的新家'],
    ['ja', 'クイック案件', '花さんと大輝さんの家'],
    ['id', 'Pekerjaan singkat', 'Rumah untuk Hana & Umar'],
    ['es', 'Encargo rápido', 'Casa para Ana & Omar'],
    ['pt', 'Trabalho rápido', 'Casa para Helena & Omar'],
    ['hi', 'छोटा प्रोजेक्ट', 'हर्षा और उमर का घर'],
  ])('shows the quick job and a commission house in %s', async (lang, quickName, commissionName) => {
    await setLanguage(lang);
    const quick = quickJobLayout(quickJobCommission(), 0);
    expect(quick.name).toBe('Quick job');
    expect(shownHouseName(quick.name, quick.commission)).toBe(quickName);
    expect(houseLabel('Quick job')).toBe(quickName);
    expect(houseLabel('Quick job (3)')).toBe(`${quickName} (3)`);
    const house = commissionLayout(commissionFor(['hana', 'omar']), 0);
    expect(shownHouseName(house.name, house.commission)).toBe(commissionName);
    expect(houseLabel(house.name)).toBe(commissionName);
  });
});

describe('challenge house names (#909)', () => {
  it('shows a brief’s house under the brief’s name in the language shown, saved in English', async () => {
    const starter = challengeLayout(CHALLENGES[0]!, 0);
    expect(starter.name).toBe('Starter home');
    expect(shownHouseName(starter.name, starter.commission, starter.challenge)).toBe('Starter home');
    await setLanguage('de');
    for (const challenge of CHALLENGES) {
      const house = challengeLayout(challenge, 0);
      expect(shownHouseName(house.name, house.commission, house.challenge)).toBe(challenge.name);
      expect(shownHouseName(`${house.name} (2)`, null, house.challenge)).toBe(`${challenge.name} (2)`);
    }
  });

  it('translates the name only for a house played under that brief; a name alone stays as typed', async () => {
    await setLanguage('de');
    const full = challengeLayout(challengeById('full-house')!, 0);
    // Renamed by the player: as typed.
    expect(shownHouseName('Unser Haus', null, full.challenge)).toBe('Unser Haus');
    // Another brief's name, or no brief at all: as typed.
    expect(shownHouseName('Starter home', null, full.challenge)).toBe('Starter home');
    expect(shownHouseName('Full house')).toBe('Full house');
    // A brief this version doesn't know.
    expect(shownHouseName('Full house', null, { id: 'from-the-future' })).toBe('Full house');
    // Name-only contexts (a library entry, a restore point) keep the old rule.
    expect(houseLabel('Full house')).toBe('Full house');
  });

  it('every brief has its message key, and the key names it', () => {
    for (const challenge of CHALLENGES) {
      const key = challengeNameKey(challenge.id);
      expect(key, challenge.id).not.toBeNull();
      expect(ENGLISH.game[key!]).toBe(challenge.savedName);
    }
    expect(Object.keys(CHALLENGE_KEYS).sort()).toEqual(CHALLENGES.map((challenge) => challenge.id).sort());
    expect(challengeNameKey('constructor')).toBeNull();
  });
});
