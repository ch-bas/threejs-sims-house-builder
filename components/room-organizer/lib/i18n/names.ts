/**
 * Shown names of catalogue things in the current language (#1041). A save
 * keeps its English `name`; only what is shown is translated. An item the
 * player renamed keeps the player's name.
 *
 * English shows exactly what it showed before: every function returns the
 * English text it would have shown (the stored name, the list's label). In
 * another language a name is translated only when it is one the catalogue
 * knows for that type: the catalogue's own, a door or window style's, or one
 * placed items carried before the catalogue had it (`NAME_ALIASES`).
 */
import { houseNameEnglish, houseNameShown, parseHouseName } from '../career/names';
import { challengeNameKey } from '../challenge-keys';
import { FURNITURE_CATALOG } from '../constants';
import { cozyHouseName } from '../cozy-prompts';
import { catalogue } from './en/catalogue';
import { ENGLISH, getLanguage, t, type MessageId } from './index';
import type { CommissionRef } from '../career/types';
import type { RoomTemplateKey } from '../constants';
import type { QualityChoice } from '../render-quality';
import type { RoomShapeId } from '../room-shapes';
import type { CatalogItem, FurnitureItem, GroundKind, LayoutChallenge, LayoutCozy, PersonBodyName, ThemeKey } from '../types';

type CatalogueKey = keyof typeof catalogue;

function isKey(key: string): key is CatalogueKey {
  return Object.hasOwn(catalogue, key);
}

/** `key` in the current language; `english` in English or when the key is unknown. */
function shown(key: string, english: string): string {
  if (getLanguage() === 'en' || !isKey(key)) return english;
  return t(`catalogue.${key}` as MessageId);
}

/** `key` in the current language, its English text in English; `fallback` when unknown. */
function byId(key: string, fallback: string): string {
  return isKey(key) ? shown(key, catalogue[key]) : fallback;
}

/** The catalogue key of an entry: its type, with its door or window style or stairs shape. */
export function catalogueEntryKey(entry: Pick<CatalogItem, 'type' | 'openingStyle' | 'stairsShape'>): string {
  if (entry.openingStyle !== undefined) return `${entry.type}:${entry.openingStyle}`;
  if (entry.stairsShape !== undefined) return `${entry.type}:${entry.stairsShape}`;
  return entry.type;
}

/**
 * Names placed items carry that no catalogue entry has: the templates' own
 * (an office chair before there was one, a desk lamp, a sink), the old pool
 * name, and the camera menu's form factors (`panels/cctv-menu.tsx`).
 */
export const NAME_ALIASES: ReadonlyArray<{ type: string; name: string; key: CatalogueKey }> = [
  { type: 'chair', name: 'Office Chair', key: 'office-chair' },
  { type: 'lamp', name: 'Desk Lamp', key: 'lamp:desk' },
  { type: 'plant', name: 'Plant', key: 'plant' },
  { type: 'bathroom-sink', name: 'Sink', key: 'bathroom-sink' },
  { type: 'kitchen-sink', name: 'Sink', key: 'kitchen-sink' },
  { type: 'pool', name: 'Pool', key: 'pool' },
  { type: 'security-camera', name: 'Dome Camera', key: 'security-camera:dome' },
  { type: 'security-camera', name: 'Bullet Camera', key: 'security-camera:bullet' },
  { type: 'security-camera', name: 'PTZ Camera', key: 'security-camera:ptz' },
  { type: 'security-camera', name: 'Indoor Camera', key: 'security-camera:indoor' },
  { type: 'security-camera', name: 'Battery Camera', key: 'security-camera:battery' },
];

let names: Map<string, string> | null = null;

/** Type + English name → catalogue key, built on first use. */
function knownNames(): Map<string, string> {
  if (names) return names;
  const map = new Map<string, string>();
  for (const entry of FURNITURE_CATALOG as readonly CatalogItem[]) map.set(`${entry.type}\n${entry.name}`, catalogueEntryKey(entry));
  for (const alias of NAME_ALIASES) map.set(`${alias.type}\n${alias.name}`, alias.key);
  names = map;
  return map;
}

/**
 * The catalogue name for a type, given its English name. The name decides:
 * one the catalogue knows for that type (any of its styles) is translated,
 * anything else is shown as it is. `style` is accepted so a caller holding
 * an item's style can pass it; it never translates a name it doesn't match.
 */
export function catalogueName(type: string, englishName: string, _style?: string): string {
  const key = knownNames().get(`${type}\n${englishName}`);
  return key === undefined ? englishName : shown(key, englishName);
}

/** The name to show for a placed item: translated when it still has a catalogue name, the player's own otherwise. */
export function itemLabel(item: Pick<FurnitureItem, 'type' | 'name'> & { openingStyle?: string | undefined }): string {
  return catalogueName(item.type, item.name, item.openingStyle);
}

/** The catalogue key of a colour variant name ("Dove grey" → `variant:dove-grey`). */
function variantKey(name: string): string {
  return `variant:${name.toLowerCase().replace(/\s+/g, '-')}`;
}

/** A colour variant's shown name (the stored name when the catalogue doesn't know it). */
export function variantLabel(name: string): string {
  return shown(variantKey(name), name);
}

/** One of the eight bodies a placed person can be (#1201), by what they wear. */
export function personBodyLabel(body: PersonBodyName): string {
  return t(`people.${body}`);
}

/** A catalogue category's label (`CATEGORIES`). */
export function categoryLabel(key: string): string {
  return byId(`category:${key}`, key);
}

/** The item popover's short label for a door or window type ("Sliding", "Panes"). */
export function openingStyleLabel(type: 'door' | 'window', style: string): string {
  return byId(`style:${type}:${style}`, style);
}

/** A theme's name (`THEME_LIST`). */
export function themeLabel(key: ThemeKey): string {
  return byId(`theme:${key}`, key);
}

/** A theme's one-line description. */
export function themeDescription(key: ThemeKey): string {
  return byId(`theme:${key}:description`, '');
}

/** A furniture set's name: a built-in set's in the current language, a custom set's as the player named it. */
export function setLabel(set: { key: string; label: string }): string {
  const key = `set:${set.key}`;
  return isKey(key) && catalogue[key] === set.label ? shown(key, set.label) : set.label;
}

/** A furniture set's description, the same way as `setLabel`. */
export function setDescription(set: { key: string; description: string }): string {
  const key = `set:${set.key}:description`;
  return isKey(key) && catalogue[key] === set.description ? shown(key, set.description) : set.description;
}

/** A room template's name, without the picker's emoji ("Living Room"). */
export function templateLabel(key: RoomTemplateKey): string {
  return byId(`template:${key}`, key);
}

/** A room shape's name (`ROOM_SHAPES`). */
export function roomShapeLabel(id: RoomShapeId): string {
  return byId(`shape:${id}`, id);
}

/** A garden surface's name (`GROUND_LABELS`), capitalised as a label. */
export function groundLabel(kind: GroundKind): string {
  return byId(`ground:${kind}`, kind);
}

/** A photo shot preset's name (`SHOT_PRESETS`). */
export function shotPresetLabel(id: string): string {
  return byId(`preset:${id}`, id);
}

/** A render quality choice's name. */
export function qualityLabel(choice: QualityChoice): string {
  return byId(`quality:${choice}`, choice);
}

/** A weather's name; anything unknown reads Clear. */
export function weatherLabel(weather: string): string {
  return byId(`weather:${weather}`, byId('weather:clear', 'Clear'));
}

/** A time-of-day preset's name (`TIME_PRESETS` keys: dawn, noon, dusk, midnight). */
export function timePresetLabel(key: string): string {
  return byId(`time:${key}`, key);
}

const UPPER_FLOOR_NAMES: readonly string[] = ['First Floor', 'Second Floor', 'Third Floor', 'Fourth Floor'];

/**
 * The storey a default floor name stands for (0 = ground), or null for a
 * name the player gave: "Ground Floor" / "Ground", "First Floor" …
 * "Fourth Floor", "Floor N" (N counts the ground floor as 1, as the reducer
 * names a fifth storey and up).
 */
export function defaultFloorLevel(name: string): number | null {
  if (name === 'Ground Floor' || name === 'Ground') return 0;
  const upper = UPPER_FLOOR_NAMES.indexOf(name);
  if (upper >= 0) return upper + 1;
  const numbered = /^Floor ([1-9]\d?)$/.exec(name);
  return numbered ? Number(numbered[1]) - 1 : null;
}

/**
 * The name to show for a floor: a default name ("Ground Floor", "First
 * Floor", "Floor 5") in the current language, a renamed floor as typed. The
 * stored name stays English; English shows it unchanged.
 */
export function floorLabel(floor: { name: string }): string {
  if (getLanguage() === 'en') return floor.name;
  const level = defaultFloorLevel(floor.name);
  if (level === null) return floor.name;
  return level === 0 ? t('aHeader.floorGround') : t('aHeader.floorUpper', { level, number: level + 1 });
}

/** A library copy's " (2)" suffix (`freeLibraryName`), split off the name it was added to. */
function splitCopySuffix(name: string): { base: string; suffix: string } {
  const match = / \(\d+\)$/.exec(name);
  return match ? { base: name.slice(0, match.index), suffix: match[0] } : { base: name, suffix: '' };
}

/** A default or generated name in the current language; null for one the player typed. */
function generatedHouseName(name: string): string | null {
  if (name === 'My Home') return t('aHeader.houseDefault');
  if (name === 'Untitled') return t('aHeader.houseUntitled');
  const career = parseHouseName(name);
  return career ? houseNameShown(career.residents, career.quick) : null;
}

/**
 * The name to show for a house known by its name only (a library entry, a
 * restore point): the default "My Home" or "Untitled" and the career's own
 * ("Quick job", "House for Ada & Ben", each with a library copy's " (2)")
 * in the current language, any other as typed. A house at hand goes through
 * `shownHouseName`, which reads its brief.
 */
export function houseLabel(name: string): string {
  if (getLanguage() === 'en') return name;
  const { base, suffix } = splitCopySuffix(name);
  const shown = generatedHouseName(base);
  return shown === null ? name : `${shown}${suffix}`;
}

/**
 * The name to show for a house: a commission's (`layout.commission`) from
 * its brief, so the house and the brief card name the clients alike; one the
 * player renamed as typed; any other through `houseLabel`. Saved names stay
 * English: a house still carrying the English name its brief generated is
 * the one shown translated.
 */
export function shownHouseName(
  name: string,
  commission?: Pick<CommissionRef, 'quick' | 'brief'> | null,
  challenge?: Pick<LayoutChallenge, 'id'> | null,
  cozy?: Pick<LayoutCozy, 'id'> | null
): string {
  if (getLanguage() === 'en') return name;
  // A cosy prompt's house (#1124), still under the English name its prompt gave it.
  if (cozy) {
    const { base, suffix } = splitCopySuffix(name);
    const shown = cozyHouseName(base);
    if (shown !== null) return `${shown}${suffix}`;
  }
  // A challenge house (#909) still under the English name its brief gave it.
  const brief = challenge ? challengeNameKey(challenge.id) : null;
  if (brief) {
    const { base, suffix } = splitCopySuffix(name);
    if (base === ENGLISH.game[brief]) return `${t(`game.${brief}`)}${suffix}`;
  }
  const residents = commission?.brief?.residents;
  if (commission && (commission.quick === true || residents)) {
    const quick = commission.quick === true;
    const { base, suffix } = splitCopySuffix(name);
    if (base === houseNameEnglish(residents ?? [], quick)) return `${houseNameShown(residents ?? [], quick)}${suffix}`;
  }
  return houseLabel(name);
}
