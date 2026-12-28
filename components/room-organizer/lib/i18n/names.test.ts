import { afterEach, describe, expect, it } from 'vitest';
import { templateName } from '../../panels/templates-panel';
import { CCTV_TYPE_ORDER } from '../cctv-models';
import { CATEGORIES, FURNITURE_CATALOG, ROOM_TEMPLATES, type RoomTemplateKey } from '../constants';
import { FURNITURE_SETS } from '../furniture-sets';
import { GROUND_KINDS, GROUND_LABELS } from '../grounds';
import { DOOR_STYLES, WINDOW_STYLES } from '../opening-style';
import { SHOT_PRESETS, sceneLabel } from '../photo-presets';
import { QUALITY_CHOICES } from '../render-quality';
import { ROOM_SHAPES } from '../room-shapes';
import { THEME_LIST } from '../themes';
import DE from './de';
import { catalogue as en } from './en/catalogue';
import ES from './es';
import FR from './fr';
import HI from './hi';
import ID from './id';
import JA from './ja';
import {
  NAME_ALIASES,
  catalogueEntryKey,
  catalogueName,
  categoryLabel,
  groundLabel,
  itemLabel,
  openingStyleLabel,
  qualityLabel,
  roomShapeLabel,
  setDescription,
  setLabel,
  shotPresetLabel,
  templateLabel,
  themeDescription,
  themeLabel,
  timePresetLabel,
  variantLabel,
  weatherLabel,
} from './names';
import PT from './pt';
import TR from './tr';
import ZH from './zh';
import { setLanguage } from './index';
import type { CatalogItem } from '../types';

const ENTRIES = FURNITURE_CATALOG as readonly CatalogItem[];
const OTHERS = { de: DE.catalogue, tr: TR.catalogue, fr: FR.catalogue, zh: ZH.catalogue, ja: JA.catalogue, id: ID.catalogue, es: ES.catalogue, pt: PT.catalogue, hi: HI.catalogue } as const;
const TEMPLATE_KEYS = Object.keys(ROOM_TEMPLATES) as RoomTemplateKey[];

function english(key: string): unknown {
  return Object.hasOwn(en, key) ? (en as Record<string, string>)[key] : undefined;
}

describe('catalogue names (#1041)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('gives every catalogue entry an English name equal to the catalogue, and a non-empty name in every language', () => {
    expect(ENTRIES).toHaveLength(181);
    const keys = new Set<string>();
    for (const entry of ENTRIES) {
      const key = catalogueEntryKey(entry);
      expect(keys.has(key), `${key} twice`).toBe(false);
      keys.add(key);
      expect(english(key), key).toBe(entry.name);
      for (const [lang, names] of Object.entries(OTHERS)) {
        const name = (names as Record<string, unknown>)[key];
        expect(typeof name === 'string' && name.trim().length > 0, `${lang}.${key}`).toBe(true);
      }
    }
  });

  it('names every type in every non-English language', async () => {
    for (const lang of Object.keys(OTHERS) as (keyof typeof OTHERS)[]) {
      await setLanguage(lang);
      for (const entry of ENTRIES) {
        expect(catalogueName(entry.type, entry.name, entry.openingStyle), `${lang}: ${entry.name}`).toBe(
          (OTHERS[lang] as Record<string, string>)[catalogueEntryKey(entry)]
        );
      }
    }
  });

  it('knows every colour variant', async () => {
    const variants = new Set(ENTRIES.flatMap((entry) => (entry.variants ?? []).map((variant) => variant.name)));
    expect(variants.size).toBeGreaterThan(30);
    for (const name of variants) expect(variantLabel(name)).toBe(name);
    await setLanguage('de');
    for (const name of variants) expect(variantLabel(name), name).not.toBe(`catalogue.${name}`);
    expect(variantLabel('Dove grey')).toBe('Taubengrau');
    expect(variantLabel('A colour of my own')).toBe('A colour of my own');
  });

  it('shows English exactly as the lists label it', () => {
    for (const category of CATEGORIES) expect(categoryLabel(category.key)).toBe(category.label);
    for (const theme of THEME_LIST) {
      expect(themeLabel(theme.key)).toBe(theme.label);
      expect(themeDescription(theme.key)).toBe(theme.description);
    }
    for (const set of FURNITURE_SETS) {
      expect(setLabel(set)).toBe(set.label);
      expect(setDescription(set)).toBe(set.description);
    }
    for (const key of TEMPLATE_KEYS) expect(templateLabel(key)).toBe(templateName(key));
    for (const shape of ROOM_SHAPES) expect(roomShapeLabel(shape.id)).toBe(shape.label);
    for (const kind of GROUND_KINDS) expect(groundLabel(kind)).toBe(GROUND_LABELS[kind]);
    for (const preset of SHOT_PRESETS) expect(shotPresetLabel(preset.id)).toBe(preset.label);
    expect(QUALITY_CHOICES.map(qualityLabel)).toEqual(['Auto', 'Low', 'Medium', 'High']);
    expect(['clear', 'rain', 'snow', 'constructor'].map(weatherLabel)).toEqual(['Clear', 'Rain', 'Snow', 'Clear']);
    expect(['dawn', 'noon', 'dusk', 'midnight'].map(timePresetLabel)).toEqual(['Dawn', 'Noon', 'Dusk', 'Night']);
    for (const style of DOOR_STYLES) expect(english(`style:door:${style}`), style).toBeTypeOf('string');
    for (const style of WINDOW_STYLES) expect(english(`style:window:${style}`), style).toBeTypeOf('string');
    expect(openingStyleLabel('door', 'bifold')).toBe('Bi-fold');
  });

  it('spells the template and theme names the British way (#1311)', () => {
    expect(templateLabel('twoStory')).toBe('Two-Storey Home');
    expect(ROOM_TEMPLATES.twoStory.name).toBe('Two-Storey Home');
    expect(themeLabel('cozy')).toBe('Cosy');
  });

  it('translates the lists in German and Turkish', async () => {
    await setLanguage('de');
    expect(categoryLabel('seating')).toBe('Sitzmöbel');
    expect(themeLabel('rustic')).toBe('Rustikal');
    expect(setLabel(FURNITURE_SETS[0]!)).toBe('Essgruppe');
    expect(templateLabel('livingRoom')).toBe('Wohnzimmer');
    expect(roomShapeLabel('l-shape')).toBe('L-Form');
    expect(groundLabel('deck')).toBe('Holzterrasse');
    expect(qualityLabel('medium')).toBe('Mittel');
    expect(openingStyleLabel('window', 'standard')).toBe('Sprossen');
    expect(sceneLabel(17, 'clear')).toBe('17:00 · Klar');
    expect(sceneLabel(12, 'constructor')).toBe('12:00 · Klar');
    await setLanguage('tr');
    expect(weatherLabel('snow')).toBe('Kar');
    expect(shotPresetLabel('golden')).toBe('Altın saat');
  });

  it('keeps a custom set as the player named it', async () => {
    await setLanguage('de');
    expect(setLabel({ key: 'custom-1', label: 'Dining Set' })).toBe('Dining Set');
    expect(setLabel({ key: 'dining', label: 'My dining set' })).toBe('My dining set');
    expect(setDescription({ key: 'custom-1', description: 'Mine' })).toBe('Mine');
  });

  it('shows a placed item by its catalogue name, and a renamed one by its own', async () => {
    const sofa = { type: 'sofa', name: 'Sofa' };
    const renamed = { type: 'sofa', name: 'Grandma’s sofa' };
    const double = { type: 'door', name: 'Double Door', openingStyle: 'double' };
    expect(itemLabel(sofa)).toBe('Sofa');
    expect(itemLabel(double)).toBe('Double Door');
    await setLanguage('de');
    expect(itemLabel({ type: 'bed', name: 'Double Bed' })).toBe('Doppelbett');
    expect(itemLabel(renamed)).toBe('Grandma’s sofa');
    expect(itemLabel(double)).toBe('Doppeltür');
    // Another type's name is the player's: a sofa called "Chair" is not a chair.
    expect(itemLabel({ type: 'sofa', name: 'Chair' })).toBe('Chair');
    // A name kept from another style after a type change still reads as that style's.
    expect(itemLabel({ type: 'door', name: 'Sliding Door', openingStyle: 'double' })).toBe('Schiebetür');
    expect(itemLabel({ type: 'constructor', name: 'Chair' })).toBe('Chair');
    await setLanguage('tr');
    expect(itemLabel({ type: 'bunk-bed', name: 'Bunk Bed' })).toBe('Ranza');
    expect(itemLabel(renamed)).toBe('Grandma’s sofa');
  });

  it('knows the names placed items carry beyond the catalogue: templates and the camera menu', async () => {
    for (const alias of NAME_ALIASES) expect(english(alias.key), alias.name).toBeTypeOf('string');
    for (const type of CCTV_TYPE_ORDER) {
      expect(NAME_ALIASES.some((alias) => alias.type === 'security-camera' && alias.name === `${type} Camera`), type).toBe(true);
    }
    const templateItems = TEMPLATE_KEYS.flatMap((key) => ROOM_TEMPLATES[key].floors.flatMap((floor) => floor.items));
    for (const item of templateItems) expect(itemLabel(item)).toBe(item.name);
    await setLanguage('de');
    const german = new Set(Object.values(DE.catalogue));
    for (const item of templateItems) expect(german.has(itemLabel(item)), `${item.type}: ${item.name}`).toBe(true);
    expect(itemLabel({ type: 'chair', name: 'Office Chair' })).toBe('Bürostuhl');
    expect(itemLabel({ type: 'lamp', name: 'Desk Lamp' })).toBe('Schreibtischleuchte');
    expect(itemLabel({ type: 'security-camera', name: 'PTZ Camera' })).toBe('PTZ-Kamera');
  });
});
