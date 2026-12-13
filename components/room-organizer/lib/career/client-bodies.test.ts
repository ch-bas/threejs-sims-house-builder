import { describe, expect, it } from 'vitest';
import { CLIENT_BODIES, PERSON_BODIES, isWorkBody } from '../person-measures';
import { householdBodies } from './client-bodies';
import { generateCommission } from './commissions';
import type { Resident } from './types';

const adult = (id: string): Resident => ({ id, nameKey: 'ana', age: 30, traits: ['cook'] });
const child = (id: string): Resident => ({ id, nameKey: 'ben', age: 8, traits: ['child'] });

describe('householdBodies (#1207)', () => {
  it('dresses the first grown-up as the client, in work clothes, and the rest in everyday bodies, no two alike', () => {
    const bodies = householdBodies({ seed: 42, residents: [child('r0'), adult('r1'), adult('r2'), child('r3')] });
    expect(bodies).toHaveLength(4);
    expect(CLIENT_BODIES).toContain(bodies[1]);
    for (const i of [0, 2, 3]) expect(PERSON_BODIES.map((spec) => spec.name)).toContain(bodies[i]);
    expect(new Set(bodies).size).toBe(4);
  });

  it('gives a brief the same faces every time, and different briefs different clients', () => {
    const residents = [adult('r0'), adult('r1')];
    expect(householdBodies({ seed: 7, residents })).toEqual(householdBodies({ seed: 7, residents }));
    const clients = new Set(Array.from({ length: 40 }, (_, seed) => householdBodies({ seed, residents })[0]));
    expect(clients.size).toBe(CLIENT_BODIES.length);
  });

  it('never sends the delivery person as a client, nor a client with no grown-up', () => {
    for (let seed = 0; seed < 50; seed++) expect(householdBodies({ seed, residents: [adult('r0')] })[0]).not.toBe('delivery');
    expect(householdBodies({ seed: 3, residents: [child('r0'), child('r1')] }).some(isWorkBody)).toBe(false);
  });

  it('works on generated briefs', () => {
    const commission = generateCommission(1234, 3);
    const bodies = householdBodies(commission);
    expect(bodies).toHaveLength(commission.residents.length);
    expect(bodies.filter(isWorkBody)).toHaveLength(1);
  });
});
