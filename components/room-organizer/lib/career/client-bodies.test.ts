import { describe, expect, it } from 'vitest';
import { ALL_BODIES, CHILD_BODIES, CLIENT_BODIES, PERSON_BODIES, isChildBody, isWorkBody } from '../person-measures';
import { ELDER_BODIES, childScale, householdBodies, householdScales } from './client-bodies';
import { generateCommission } from './commissions';
import { FIRST_NAME_KEYS, nameGender } from './names';
import type { Resident } from './types';

const person = (id: string, nameKey: string, age: number, traits: Resident['traits'] = ['cook']): Resident => ({ id, nameKey, age, traits });
const woman = (id: string, nameKey = 'maya', age = 30) => person(id, nameKey, age);
const man = (id: string, nameKey = 'leo', age = 30) => person(id, nameKey, age);
const girl = (id: string, nameKey = 'zoe', age = 8) => person(id, nameKey, age, ['child']);
const boy = (id: string, nameKey = 'ben', age = 8) => person(id, nameKey, age, ['child']);

/** A body's gender: its skeleton's. */
const genderOf = (name: string) => ALL_BODIES.find((spec) => spec.name === name)!.skeleton;

describe('householdBodies (#1207)', () => {
  it('dresses the first grown-up as the client, in work clothes, the other grown-ups in everyday bodies and the children as children (#1197)', () => {
    const bodies = householdBodies({ seed: 42, residents: [girl('r0'), woman('r1'), man('r2'), boy('r3')] });
    expect(bodies).toHaveLength(4);
    expect(CLIENT_BODIES).toContain(bodies[1]);
    expect(PERSON_BODIES.map((spec) => spec.name)).toContain(bodies[2]);
    expect(bodies[0]).toBe('girl');
    expect(bodies[3]).toBe('boy');
  });

  it('follows the brief: a woman’s name gets a woman’s body, a man’s a man’s, a girl the girl, a boy the boy (#1197 review)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const commission = generateCommission(seed * 7919 + 13, 1 + (seed % 4));
      householdBodies(commission).forEach((body, i) => {
        const resident = commission.residents[i]!;
        expect(genderOf(body), `${seed} ${resident.nameKey} ${body}`).toBe(nameGender(resident.nameKey));
        expect(isChildBody(body)).toBe(resident.traits.includes('child'));
      });
    }
    // Every name is on one list or the other.
    for (const key of FIRST_NAME_KEYS) expect(nameGender(key)).not.toBeNull();
    expect(nameGender('maya')).toBe('female');
    expect(nameGender('leo')).toBe('male');
  });

  it('dresses elders in everyday bodies, the oldest-looking first, never in work clothes', () => {
    for (let seed = 0; seed < 30; seed++) {
      const bodies = householdBodies({ seed, residents: [woman('r0', 'rosa', 72), man('r1', 'hugo', 75)] });
      expect(bodies).toEqual([ELDER_BODIES.female, ELDER_BODIES.male]);
      const three = householdBodies({ seed, residents: [man('r0'), woman('r1'), boy('r2'), woman('r3', 'ada', 80)] });
      expect(isWorkBody(three[0]!)).toBe(true);
      expect(three[3]).toBe(ELDER_BODIES.female);
    }
  });

  it('keeps grown-ups apart while there are bodies enough', () => {
    for (let seed = 0; seed < 30; seed++) {
      const bodies = householdBodies({ seed, residents: [woman('r0'), woman('r1', 'ada'), woman('r2', 'emma'), woman('r3', 'nora')] });
      expect(new Set(bodies).size, `${seed}`).toBe(4);
    }
  });

  it('gives a brief the same faces every time, and different briefs different clients', () => {
    const residents = [woman('r0'), man('r1')];
    expect(householdBodies({ seed: 7, residents })).toEqual(householdBodies({ seed: 7, residents }));
    const clients = new Set(Array.from({ length: 40 }, (_, seed) => householdBodies({ seed, residents })[0]));
    // Two women in work clothes: the builder and the pilot.
    expect([...clients].sort()).toEqual(['builder', 'pilot']);
  });

  it('never sends the delivery person as a client, nor a client with no grown-up', () => {
    for (let seed = 0; seed < 50; seed++) expect(householdBodies({ seed, residents: [man('r0')] })[0]).not.toBe('delivery');
    expect(householdBodies({ seed: 3, residents: [girl('r0'), boy('r1')] }).some(isWorkBody)).toBe(false);
  });

  it('works on generated briefs', () => {
    const commission = generateCommission(1234, 3);
    const bodies = householdBodies(commission);
    expect(bodies).toHaveLength(commission.residents.length);
    expect(bodies.filter(isWorkBody).length).toBeLessThanOrEqual(1);
  });
});

describe('householdScales (#1197)', () => {
  it('sizes children by age, 0.8 at 3 to 1 at 14, and leaves grown-ups to the walkers', () => {
    expect(childScale(3)).toBeCloseTo(0.8);
    expect(childScale(14)).toBeCloseTo(1);
    expect(childScale(1)).toBeCloseTo(0.8);
    expect(childScale(8.5)).toBeCloseTo(0.9);
    expect(householdScales({ residents: [woman('r0'), girl('r1', 'zoe', 3), boy('r2', 'ben', 14)] })).toEqual([null, 0.8, 1]);
    expect(CHILD_BODIES).toHaveLength(2);
  });
});
