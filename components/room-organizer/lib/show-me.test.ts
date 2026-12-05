import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SHOW_ME_BY_ISSUE,
  SHOW_ME_PLACES,
  drawerWanted,
  isShowMeId,
  showMeAvailable,
  showMeFor,
  showMeSelector,
  type ShowMeId,
  type ShowMePlace,
} from './show-me';

// What's new "Show me" (#931): a line's hints to a place on screen.

const FREE = { touring: false, exploring: false, gameMode: false, compact: false };

describe('showMeFor', () => {
  it('maps a line’s issue to its place, the first one that has a place', () => {
    expect(showMeFor(['#785'])).toBe('roof');
    expect(showMeFor(['#1', '#1036'])).toBe('house-menu');
    expect(showMeFor(['#1023', '#1024'])).toBe('career');
  });

  it('takes a marker before any issue, and ignores unknown markers', () => {
    expect(showMeFor(['#785', 'language'])).toBe('language');
    expect(showMeFor(['nowhere', '#785'])).toBe('roof');
  });

  it('is null without hints or without a place', () => {
    expect(showMeFor(undefined)).toBeNull();
    expect(showMeFor([])).toBeNull();
    expect(showMeFor(['#1'])).toBeNull();
    expect(showMeFor(['#abc', '1036'])).toBeNull();
    // Object's own keys are no places.
    expect(showMeFor(['constructor', 'toString'])).toBeNull();
  });
});

describe('showMeAvailable', () => {
  it('opens nothing in a tour or in EXPLORE', () => {
    expect(showMeAvailable('roof', FREE)).toBe(true);
    expect(showMeAvailable('roof', { ...FREE, touring: true })).toBe(false);
    expect(showMeAvailable('language', { ...FREE, exploring: true })).toBe(false);
  });

  it('offers the career only in the game', () => {
    expect(showMeAvailable('career', FREE)).toBe(false);
    expect(showMeAvailable('career', { ...FREE, gameMode: true })).toBe(true);
  });

  it('offers the shortcut sheet only off a phone', () => {
    expect(showMeAvailable('shortcuts', FREE)).toBe(true);
    expect(showMeAvailable('shortcuts', { ...FREE, compact: true })).toBe(false);
  });
});

describe('drawerWanted', () => {
  it('opens the drawer for its panels and the folded house menu, closes it for the rest', () => {
    const roof: ShowMePlace = SHOW_ME_PLACES.roof;
    const house: ShowMePlace = SHOW_ME_PLACES['house-menu'];
    expect(drawerWanted(roof, false)).toBe(true);
    expect(drawerWanted(house, true)).toBe(true);
    expect(drawerWanted(house, false)).toBe(false);
    expect(drawerWanted(SHOW_ME_PLACES.language, false)).toBe(false);
    expect(drawerWanted(SHOW_ME_PLACES.shortcuts, true)).toBe(false);
  });
});

describe('the places on screen', () => {
  const root = join(__dirname, '..');
  const marked = (file: string) => readFileSync(join(root, file), 'utf8');
  const drawer = marked('panels/sidebar-drawer.tsx');
  const view = marked('panels/view-options.tsx');
  const house = marked('panels/house-menu.tsx');

  it('every place has its mark where it opens', () => {
    for (const id of Object.keys(SHOW_ME_PLACES) as ShowMeId[]) {
      const place: ShowMePlace = SHOW_ME_PLACES[id];
      switch (place.kind) {
        case 'drawer':
          expect(drawer, id).toContain(`<ShowMeSection name="drawer.${place.section}">`);
          break;
        case 'view':
          // The switches carry `view.<key>` from their option; the rest a literal mark.
          if (!view.includes('data-show-me={`view.${option.key}`}')) throw new Error('switch marks are gone');
          if (['language', 'quality', 'help', 'photo', 'units'].includes(place.section)) expect(view, id).toContain(`data-show-me="view.${place.section}"`);
          break;
        case 'house':
          expect(house.match(/data-show-me="house"/g)).toHaveLength(2);
          break;
        case 'shortcuts':
          break;
        default:
          throw new Error('unknown place');
      }
    }
  });

  it('every mapped issue points to a place, and selectors name the mark', () => {
    for (const id of Object.values(SHOW_ME_BY_ISSUE)) expect(isShowMeId(id)).toBe(true);
    expect(showMeSelector('roof')).toBe('[data-show-me="drawer.roof"]');
    expect(showMeSelector('measure')).toBe('[data-show-me="view.measurementMode"]');
    expect(showMeSelector('house-menu')).toBe('[data-show-me="house"]');
    expect(showMeSelector('shortcuts')).toBe('');
  });
});
