import { describe, expect, it } from 'vitest';
import { CHILD_BODIES, CLIENT_BODIES, PERSON_BODIES, isChildBody, isWorkBody } from '../person-measures';
import { householdBodies } from './client-bodies';
import { generateCommission } from './commissions';
import type { Resident } from './types';

const adult = (id: string): Resident => ({ id, nameKey: 'ana', age: 30, traits: ['cook'] });
const child = (id: string): Resident => ({ id, nameKey: 'ben', age: 8, traits: ['child'] });

describe('householdBodies (#1207)', () => {
  it('dresses the first grown-up as the client, in work clothes, the other grown-ups in everyday bodies and the children as children (#1197)', () => {
    const bodies = householdBodies({ seed: 42, residents: [child('r0'), adult('r1'), adult('r2'), child('r3')] });
    expect(bodies).toHaveLength(4);
    expect(CLIENT_BODIES).toContain(bodies[1]);
    expect(PERSON_BODIES.map((spec) => spec.name)).toContain(bodies[2]);
    // A girl and a boy: two children are never twins.
    expect([bodies[0], bodies[3]].sort()).toEqual(CHILD_BODIES.map((spec) => spec.name).sort());
    expect(new Set(bodies).size).toBe(4);
  });

  it('never draws a grown-up as a child, nor a child as a grown-up', () => {
    for (let seed = 0; seed < 30; seed++) {
      const residents = [adult('r0'), child('r1'), adult('r2'), child('r3'), child('r4')];
      householdBodies({ seed, residents }).forEach((body, i) => expect(isChildBody(body), `${seed} ${i}`).toBe(residents[i]!.traits.includes('child')));
    }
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
