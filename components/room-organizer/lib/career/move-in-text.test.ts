import { afterEach, describe, expect, it } from 'vitest';
import { LANGS, setLanguage } from '../i18n';
import { familyCommission, familyHouse, spoilt, without } from './__testfixtures__/houses';
import { CRITIC_KINDS } from './critic';
import { DAY_KINDS, runMoveIn } from './move-in';
import { findingLine, findingText, residentNamer, saidBy, wishLabel } from './move-in-text';
import type { HouseFinding, WishId } from './types';

const family = familyCommission();
const names = residentNamer(family.residents, (resident) => (resident.id === 'r0' ? 'Ana' : `Kid ${resident.id}`));

/** One finding of every kind, with every slot its message reads. */
const every: HouseFinding[] = [...CRITIC_KINDS, ...DAY_KINDS].map((kind) => ({
  kind,
  tone: 'bad',
  weight: -1,
  params: { metres: 12, minutes: 27, item: 'fridge', room: 'bedroom', count: 3, seats: 2, people: 4, floor: 1, hours: 6 },
  residentId: 'r0',
}));

afterEach(async () => {
  await setLanguage('en');
});

describe('the words of the move-in day', () => {
  it('words every kind of finding, slots filled, in every language', async () => {
    for (const lang of LANGS) {
      await setLanguage(lang);
      for (const finding of every) {
        for (const text of [findingText(finding, names), findingLine(finding, names)]) {
          expect(text, `${lang} ${finding.kind}`).not.toMatch(/[{}]|undefined|careerMoveIn\./);
          expect(text.length).toBeGreaterThan(3);
        }
      }
    }
  }, 30000);

  it('puts lengths, items and names into English sentences', () => {
    const [toilet, trip, queue] = [
      every.find((f) => f.kind === 'longWalkToToilet')!,
      every.find((f) => f.kind === 'longTrip')!,
      every.find((f) => f.kind === 'queuedBathroom')!,
    ];
    expect(findingText(toilet, names)).toBe('A 12 m walk from a bed to the toilet');
    expect(findingText(trip, names)).toBe('Ana walked 12 m to one thing: Refrigerator');
    expect(findingText(queue, names)).toBe('Ana queued 27 min for the bathroom');
    expect(findingLine({ kind: 'worktopShort', tone: 'bad', weight: -4, params: { metres: 0.6 } }, names)).toBe('This kitchen’s tiny!');
    expect(saidBy({ ...toilet, residentId: 'r2' }, names)).toBe('Kid r2: “Such a long way to the toilet at night!”');
  });

  it('names residents from the caller, else by their place in the household', () => {
    expect(residentNamer(family.residents)('r2')).toBe('Resident 3');
  });

  it('voices every line the day says', () => {
    const flawed = spoilt(({ ground, upper }) => {
      without(ground, 'table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2', 'counter', 'sink');
      without(upper, 'w-bed');
    });
    for (const result of [runMoveIn(familyHouse(), family), runMoveIn(flawed, family)]) {
      for (const event of result.events.filter((e) => e.what === 'said')) {
        expect(saidBy(event.finding!, names)).toMatch(/: “.+”$/);
      }
    }
  });

  it('names every wish', () => {
    const ids: WishId[] = ['kitchenWithWorktop', 'homeOffice', 'noStairsNeeded', 'kidsShareBedroom', 'tableSeatsEveryone', 'gardenSeat', 'bathroomEveryFloor', 'bedroomAwayFromLiving', 'readingCorner', 'musicCorner', 'brightRooms', 'underBudget'];
    expect(new Set(ids.map(wishLabel)).size).toBe(ids.length);
  });
});
