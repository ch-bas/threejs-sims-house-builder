import { afterEach, describe, expect, it } from 'vitest';
import { layoutReducer } from '../../hooks/layout-reducer';
import { INITIAL_LAYOUT } from '../initial-layout';
import { defaultFloorLevel, floorLabel, houseLabel } from './names';
import { setLanguage, type Lang } from './index';

const DEFAULT_FLOORS = ['Ground Floor', 'First Floor', 'Second Floor', 'Third Floor', 'Fourth Floor', 'Floor 6', 'Ground'];

afterEach(async () => {
  await setLanguage('en');
});

describe('default floor and house names (#1041)', () => {
  it('reads the storey a default name stands for, and nothing from a renamed floor', () => {
    expect(DEFAULT_FLOORS.map(defaultFloorLevel)).toEqual([0, 1, 2, 3, 4, 5, 0]);
    for (const name of ['Loft', 'ground floor', 'Ground Floor copy', 'Floor', 'Floor 0', 'Erdgeschoss']) expect(defaultFloorLevel(name), name).toBeNull();
  });

  it('shows the stored names unchanged in English', () => {
    for (const name of [...DEFAULT_FLOORS, 'Loft']) expect(floorLabel({ name })).toBe(name);
    for (const name of ['My Home', 'Untitled', 'Beach house']) expect(houseLabel(name)).toBe(name);
  });

  it.each<[Lang, string, string, string, string, string]>([
    ['de', 'Erdgeschoss', '1. Obergeschoss', '5. Obergeschoss', 'Mein Zuhause', 'Unbenannt'],
    ['tr', 'Zemin kat', '1. kat', '5. kat', 'Evim', 'Adsız'],
    ['fr', 'Rez-de-chaussée', '1er étage', '5e étage', 'Ma maison', 'Sans titre'],
    ['zh', '一楼', '二楼', '六楼', '我的家', '未命名'],
    ['ja', '1 階', '2 階', '6 階', 'マイホーム', '無題'],
  ])('translates the defaults in %s and keeps a renamed floor as typed', async (lang, ground, first, sixth, home, untitled) => {
    await setLanguage(lang);
    expect(floorLabel({ name: 'Ground Floor' })).toBe(ground);
    expect(floorLabel({ name: 'Ground' })).toBe(ground);
    expect(floorLabel({ name: 'First Floor' })).toBe(first);
    expect(floorLabel({ name: 'Floor 6' })).toBe(sixth);
    expect(floorLabel({ name: 'Loft' })).toBe('Loft');
    expect(floorLabel({ name: 'Ground Floor copy' })).toBe('Ground Floor copy');
    expect(houseLabel('My Home')).toBe(home);
    expect(houseLabel('Untitled')).toBe(untitled);
    expect(houseLabel('Beach house')).toBe('Beach house');
  });

  it('keeps the saved names English in another language', async () => {
    await setLanguage('de');
    const state = layoutReducer({ layout: INITIAL_LAYOUT, activeFloorIndex: 0 }, { type: 'addFloor', floor: { id: 'up', floorColor: '#ffffff', items: [] } });
    expect(state.layout.name).toBe('My Home');
    expect(state.layout.floors.map((floor) => floor.name)).toEqual(['Ground Floor', 'First Floor']);
    expect(state.layout.floors.map(floorLabel)).toEqual(['Erdgeschoss', '1. Obergeschoss']);
  });
});
