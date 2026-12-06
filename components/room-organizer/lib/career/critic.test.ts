import { describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from '../__testfixtures__/fixtures';
import { door, familyHouse, item, moved, spoilt, wall, without } from './__testfixtures__/houses';
import { CRITIC_KINDS, critiqueHouse } from './critic';
import { buildHouseWorld } from './house-world';
import type { RoomLayout } from '../types';
import type { HouseFinding } from './types';

function kinds(layout: RoomLayout, household = 4): string[] {
  return critiqueHouse(buildHouseWorld(layout), household).map((f) => f.kind);
}

function findings(layout: RoomLayout, kind: string, household = 4): HouseFinding[] {
  return critiqueHouse(buildHouseWorld(layout), household).filter((f) => f.kind === kind);
}

const good = kinds(familyHouse());

describe('the critic on a well-planned house', () => {
  it('finds its strengths and none of the flaws it has not got', () => {
    expect(good).toEqual(expect.arrayContaining(['seatFacesTv', 'worktopGenerous', 'brightRoom', 'privateBedrooms', 'kitchenNearTable', 'tableSeatsEveryone']));
    for (const flaw of ['tvNoSeat', 'worktopShort', 'darkRoom', 'bedroomOffLiving', 'bathroomOffLiving', 'doorsClash', 'doorBlocked', 'deadEndCorridor', 'crampedRoom', 'unreachableSpot', 'storeyCutOff', 'noToiletOnFloor', 'noTable', 'tableTooSmall', 'longWalkToToilet', 'kitchenFarFromTable']) {
      expect(good).not.toContain(flaw);
    }
  });

  it('gives every finding a tone that matches its weight', () => {
    for (const f of critiqueHouse(buildHouseWorld(familyHouse()), 4)) {
      expect(CRITIC_KINDS).toContain(f.kind);
      expect(f.tone === 'good' ? f.weight > 0 : f.weight < 0).toBe(true);
    }
  });
});

describe('each kind of finding (#1024)', () => {
  it('longWalkToToilet: the only toilet two storeys of walk from the beds', () => {
    const layout = spoilt(({ ground, upper }) => {
      without(upper, 'toilet');
      ground.push(item({ id: 'wc', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: -4.6, z: 3.5 }, rotation: Math.PI }));
    });
    const [walk] = findings(layout, 'longWalkToToilet');
    expect(walk?.params.metres).toBeGreaterThan(12);
    expect(walk?.itemIds).toContain('wc');
  });

  it('toiletNearBeds: a bed a few steps from the toilet', () => {
    const layout = makeLayout({
      width: 6,
      height: 4,
      floors: [
        makeFloor({
          items: [
            item({ id: 'bed', type: 'bed', width: 1.6, depth: 2.0, height: 0.6, position: { x: -1.5, z: -0.6 }, rotation: 0 }),
            item({ id: 'wc', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: 2.2, z: -1.3 }, rotation: 0 }),
          ],
        }),
      ],
    });
    expect(kinds(layout)).toContain('toiletNearBeds');
    expect(good).not.toContain('toiletNearBeds');
  });

  it('kitchenFarFromTable: the table carried upstairs', () => {
    const layout = spoilt(({ ground, upper }) => {
      const set = ['table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2'];
      for (const id of set) {
        const piece = ground.find((it) => it.id === id)!;
        upper.push({ ...piece, position: { x: piece.position!.x + 1, z: piece.position!.z - 3 } });
      }
      without(ground, ...set);
      without(upper, 'bed');
    });
    expect(kinds(layout)).toContain('kitchenFarFromTable');
  });

  it('seatFacesTv / tvNoSeat: the TV turned to the wall', () => {
    expect(good).toContain('seatFacesTv');
    const layout = spoilt(({ ground }) => moved(ground, 'tv', { rotation: 0 }));
    const out = kinds(layout);
    expect(out).toContain('tvNoSeat');
    expect(out).not.toContain('seatFacesTv');
  });

  it('worktopShort / worktopGenerous: the worktop taken out', () => {
    const layout = spoilt(({ ground }) => without(ground, 'counter', 'sink'));
    const [short] = findings(layout, 'worktopShort');
    expect(short?.params.metres).toBe(0);
    expect(good).toContain('worktopGenerous');
  });

  it('darkRoom / brightRoom: the bedroom window bricked up', () => {
    const layout = spoilt(({ upper }) => without(upper, 'w-bed'));
    const [dark] = findings(layout, 'darkRoom');
    expect(dark?.params.room).toBe('bedroom');
    expect(dark?.itemIds).toContain('bed');
    expect(findings(familyHouse(), 'brightRoom').map((f) => f.params.room).sort()).toEqual(['kitchen', 'living']);
  });

  it('bedroomOffLiving / privateBedrooms: a bed in the room off the kitchen', () => {
    const layout = spoilt(({ ground }) => {
      without(ground, 'sofa', 'tv', 'desk', 'desk-chair');
      ground.push(item({ id: 'guest-bed', type: 'bed', width: 1.6, depth: 2.0, height: 0.6, position: { x: 2.0, z: -2.8 }, rotation: 0 }));
    });
    const out = kinds(layout);
    expect(out).toContain('bedroomOffLiving');
    expect(out).not.toContain('privateBedrooms');
    expect(good).toContain('privateBedrooms');
  });

  it('bathroomOffLiving: a toilet opening onto the kitchen', () => {
    const layout = spoilt(({ ground }) => {
      without(ground, 'sofa', 'tv', 'desk', 'desk-chair');
      ground.push(item({ id: 'wc', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: 2.0, z: -3.4 }, rotation: 0 }));
      ground.push(item({ id: 'wc-basin', type: 'bathroom-sink', width: 0.6, depth: 0.45, height: 0.85, position: { x: 3.0, z: -3.5 }, rotation: 0 }));
    });
    const [exposed] = findings(layout, 'bathroomOffLiving');
    expect(exposed?.itemIds).toEqual(['door-living']);
  });

  it('doorsClash: two doors in a corner whose leaves meet', () => {
    const doors = (second: number) =>
      makeLayout({
        width: 10,
        height: 10,
        floors: [
          makeFloor({
            interiorWalls: [wall('a', 0, 0, 5, 0), wall('b', 0, 0, 0, 5)],
            items: [door('d1', 1, 0, 0), door('d2', 0, second, Math.PI / 2)],
          }),
        ],
      });
    expect([...(findings(doors(1), 'doorsClash')[0]?.itemIds ?? [])].sort()).toEqual(['d1', 'd2']);
    expect(kinds(doors(3))).not.toContain('doorsClash');
  });

  it('doorBlocked: a wardrobe in the bedroom door’s swing', () => {
    const layout = spoilt(({ upper }) => moved(upper, 'wardrobe', { position: { x: 2.5, z: -2.5 }, rotation: Math.PI / 2 }));
    const [blocked] = findings(layout, 'doorBlocked');
    expect(blocked?.itemIds).toEqual(['door-bed', 'wardrobe']);
  });

  it('deadEndCorridor: a long empty strip with one door', () => {
    const strip = (doors: number) =>
      makeLayout({
        width: 8,
        height: 6,
        floors: [
          makeFloor({
            interiorWalls: [wall('w', -4, 1.6, 4, 1.6)],
            items: [
              door('in', -2, 1.6, Math.PI),
              ...(doors > 1 ? [door('out', 2, 3, Math.PI)] : []),
              item({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: -2 }, rotation: 0 }),
            ],
          }),
        ],
      });
    expect(kinds(strip(1))).toContain('deadEndCorridor');
    expect(kinds(strip(2))).not.toContain('deadEndCorridor');
  });

  it('crampedRoom: the bedroom filled wall to wall', () => {
    const layout = spoilt(({ upper }) => {
      upper.push(item({ id: 'big-wardrobe', type: 'wardrobe', width: 5.2, depth: 2.6, height: 2.0, position: { x: 0, z: -2.5 }, rotation: 0 }));
    });
    expect(findings(layout, 'crampedRoom')[0]?.params.room).toBe('bedroom');
  });

  it('unreachableSpot: the bookshelf walled into a closet', () => {
    const layout = spoilt(({ groundWalls }) => {
      groundWalls.push(wall('c1', 0.6, 4, 0.6, 2.9), wall('c2', 0.6, 2.9, 2.3, 2.9), wall('c3', 2.3, 2.9, 2.3, 4));
    });
    const [lost] = findings(layout, 'unreachableSpot');
    expect(lost?.itemIds).toEqual(['bookshelf']);
    expect(lost?.params.item).toBe('bookshelf');
  });

  it('storeyCutOff: no stairs to the bedrooms', () => {
    const layout = spoilt(({ ground }) => without(ground, 'stairs'));
    const out = findings(layout, 'storeyCutOff');
    expect(out).toHaveLength(1);
    expect(out[0]!.params.floor).toBe(1);
    // The cut-off storey isn't listed again thing by thing.
    expect(kinds(layout)).not.toContain('unreachableSpot');
  });

  it('noToiletOnFloor: the bathroom moved downstairs', () => {
    const layout = spoilt(({ ground, upper }) => {
      without(upper, 'toilet');
      ground.push(item({ id: 'wc', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: -4.6, z: 3.5 }, rotation: Math.PI }));
    });
    expect(findings(layout, 'noToiletOnFloor')[0]?.params.floor).toBe(1);
  });

  it('noTable / tableTooSmall / tableSeatsEveryone: the table and its chairs', () => {
    expect(findings(familyHouse(), 'tableSeatsEveryone')[0]?.params).toEqual({ seats: 4, people: 4 });
    const two = spoilt(({ ground }) => without(ground, 'chair-s1', 'chair-s2'));
    expect(findings(two, 'tableTooSmall')[0]?.params).toEqual({ seats: 2, people: 4 });
    expect(kinds(two, 2)).toContain('tableSeatsEveryone');
    const none = spoilt(({ ground }) => without(ground, 'table', 'chair-n1', 'chair-n2', 'chair-s1', 'chair-s2'));
    expect(kinds(none)).toContain('noTable');
  });

  it('noToilet: no toilet anywhere is a dealbreaker', () => {
    const layout = spoilt(({ upper }) => without(upper, 'toilet'));
    expect(kinds(layout)).toContain('noToilet');
    expect(good).not.toContain('noToilet');
  });

  it('openToilet: a toilet out in the open, or sharing a room with beds', () => {
    const layout = spoilt(({ upper }) => {
      upper.push(item({ id: 'wc2', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: -1.5, z: -3.4 }, rotation: 0 }));
    });
    expect(findings(layout, 'openToilet').map((f) => f.itemIds)).toEqual([['wc2']]);
    expect(good).not.toContain('openToilet');
  });

  it('a shower room without a basin is still a bathroom', () => {
    const layout = spoilt(({ upper }) => without(upper, 'basin'));
    const out = kinds(layout);
    expect(out).not.toContain('openToilet');
  });

  it('noFrontDoor: no door in from outside', () => {
    const layout = spoilt(({ ground }) => without(ground, 'front-door'));
    expect(kinds(layout)).toContain('noFrontDoor');
    expect(good).not.toContain('noFrontDoor');
  });

  it('bedInOpenSpace: a bed in the kitchen-diner', () => {
    const layout = spoilt(({ ground }) => {
      ground.push(item({ id: 'sofa-bed', type: 'single-bed', width: 0.9, depth: 2.0, height: 0.5, position: { x: -4.3, z: 2.9 }, rotation: Math.PI / 2 }));
    });
    expect(findings(layout, 'bedInOpenSpace')[0]?.itemIds).toEqual(['sofa-bed']);
  });

  it('a pet bed is no bed: not in the kitchen-diner, nor on a storey with no toilet (#1123)', () => {
    const layout = spoilt(({ ground, upper }) => {
      ground.push(item({ id: 'basket', type: 'pet-bed', category: 'people', width: 0.7, depth: 0.55, height: 0.2, position: { x: -4.3, z: 2.9 } }));
      without(upper, 'toilet');
      ground.push(item({ id: 'wc', type: 'toilet', width: 0.4, depth: 0.7, height: 0.8, position: { x: -4.6, z: 3.5 }, rotation: Math.PI }));
    });
    expect(findings(layout, 'bedInOpenSpace')).toEqual([]);
    for (const finding of findings(layout, 'noToiletOnFloor')) expect(finding.itemIds).not.toContain('basket');
  });

  it('a TV behind a partition faces nobody; one watched from bed is no complaint', () => {
    const through = spoilt(({ ground }) => {
      moved(ground, 'tv', { position: { x: -1.8, z: -2.0 }, rotation: Math.PI / 2 });
      moved(ground, 'sofa', { position: { x: 1.5, z: -2.0 }, rotation: -Math.PI / 2 });
    });
    expect(kinds(through)).toContain('tvNoSeat');
    expect(kinds(through)).not.toContain('seatFacesTv');
    const bedTv = spoilt(({ upper }) => {
      upper.push(item({ id: 'tv-bed', type: 'tv', width: 1.0, depth: 0.4, height: 0.5, position: { x: 0.5, z: -2.5 }, rotation: -Math.PI / 2 }));
    });
    expect(kinds(bedTv).filter((k) => k === 'tvNoSeat')).toHaveLength(0);
  });

  it('a seat on the landing does not make the hall a living room', () => {
    const layout = spoilt(({ upper }) => {
      upper.push(item({ id: 'landing-sofa', type: 'loveseat', width: 1.4, depth: 0.8, height: 0.8, position: { x: 4.5, z: 3.2 }, rotation: -Math.PI / 2 }));
    });
    const out = kinds(layout);
    expect(out).not.toContain('bedroomOffLiving');
    expect(out).not.toContain('bathroomOffLiving');
    expect(out).toContain('privateBedrooms');
  });

  it('a seat with a rug on the landing is still a landing', () => {
    const layout = spoilt(({ upper }) => {
      upper.push(item({ id: 'ls', type: 'loveseat', width: 1.4, depth: 0.8, height: 0.8, position: { x: 4.5, z: 3.2 }, rotation: -Math.PI / 2 }));
      upper.push(item({ id: 'rug', type: 'rug', width: 1.0, depth: 1.4, height: 0.01, position: { x: 3.8, z: 3.0 }, rotation: 0 }));
    });
    const out = kinds(layout);
    expect(out).not.toContain('bedroomOffLiving');
    expect(out).toContain('privateBedrooms');
  });

  it('a TV in the bathroom does not make the toilet open', () => {
    const layout = spoilt(({ upper }) => {
      upper.push(item({ id: 'btv', type: 'tv', width: 0.8, depth: 0.3, height: 0.5, position: { x: -2.5, z: 0.7 }, rotation: Math.PI }));
    });
    expect(kinds(layout)).not.toContain('openToilet');
  });

  it('tables pushed together in one room seat their chairs together', () => {
    const layout = spoilt(({ ground }) => {
      ground.push(item({ id: 'table2', type: 'dining-table', width: 1.6, depth: 0.9, height: 0.75, position: { x: -2.5, z: 2.9 }, rotation: 0 }));
      ground.push(item({ id: 'chair-t1', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -3.0, z: 3.7 }, rotation: Math.PI }));
      ground.push(item({ id: 'chair-t2', type: 'dining-chair', width: 0.45, depth: 0.5, height: 0.9, position: { x: -2.0, z: 3.7 }, rotation: Math.PI }));
    });
    expect(findings(layout, 'tableSeatsEveryone', 6)[0]?.params).toEqual({ seats: 6, people: 6 });
    expect(findings(familyHouse(), 'tableTooSmall', 6)[0]?.params).toEqual({ seats: 4, people: 6 });
  });

  it('the order things are stored in changes nothing', () => {
    const base = JSON.stringify(critiqueHouse(buildHouseWorld(familyHouse()), 4));
    const shuffled = spoilt(({ ground, upper, groundWalls, upperWalls }) => {
      ground.reverse();
      upper.reverse();
      groundWalls.reverse();
      upperWalls.reverse();
    });
    expect(JSON.stringify(critiqueHouse(buildHouseWorld(shuffled), 4))).toBe(base);
  });

  it('has at least twelve kinds, each tested here', () => {
    expect(CRITIC_KINDS.length).toBeGreaterThanOrEqual(12);
  });

  it('is pure: the same house, the same findings', () => {
    expect(critiqueHouse(buildHouseWorld(familyHouse()), 4)).toEqual(critiqueHouse(buildHouseWorld(familyHouse()), 4));
  });
});
