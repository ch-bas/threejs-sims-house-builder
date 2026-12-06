import { formatArea, getDisplayUnit, type LengthUnit } from './format';
import { ENGLISH, t } from './i18n';
import type { WishId } from './career/types';
import type { FloorLayout, FurnitureItem, InteriorWall, LayoutCozy, RoomLayout } from './types';

/*
 * Cosy prompts (#1124): short, relaxed decorating prompts, each with a ready
 * shell (a small lot, its doors and windows, a partition or two). No timer,
 * no funds (a shell has no hard budget), no stars and nothing to fail: the
 * wishes tick softly (`lib/cozy-wishes.ts`) and the player finishes whenever
 * they like. Pure and static. A shell stores `layout.cozy`, so the prompt
 * rides undo, saves, the library and share links with the house, like a
 * challenge brief, which it never is at the same time.
 */

/** The groups of item types a "things" wish asks for, one label each. */
export type CozyThingKey =
  | 'plant'
  | 'light'
  | 'shelf'
  | 'rug'
  | 'curtains'
  | 'bed'
  | 'kidBed'
  | 'toys'
  | 'cook'
  | 'wash'
  | 'sit'
  | 'toilet'
  | 'basin'
  | 'shower'
  | 'mirror'
  | 'flowers'
  | 'shade'
  | 'bedside'
  | 'clothes'
  | 'table'
  | 'twoSeats'
  | 'coffeeTable';

/** One soft wish: a client wish the career already checks, or some things placed. */
export type CozyWish =
  /** A career wish (`lib/career/wishes.ts` `checkWish`), for a household of no one in particular. */
  | { readonly kind: 'wish'; readonly id: WishId }
  /** Every group in `needs` has `count` (default 1) items standing inside the walls, or outside them with `outside`. */
  | {
      readonly kind: 'things';
      readonly key: CozyThingKey;
      readonly needs: readonly (readonly string[])[];
      readonly count?: number;
      readonly outside?: true;
    };

type Wall = 'north' | 'south' | 'east' | 'west';

/** A door or window on an outer wall; `along` is x on north/south, z on east/west. */
export interface CozyOpening {
  readonly type: 'door' | 'window';
  readonly wall: Wall;
  readonly along: number;
}

export interface CozyPrompt {
  readonly id: string;
  /** The message keys' stem: `cozy.p<Key>Name`, `cozy.p<Key>Line`. */
  readonly key: CozyPromptKey;
  /** The room: width (x) and depth (z) in metres. */
  readonly width: number;
  readonly depth: number;
  readonly floorColor: string;
  readonly openings: readonly CozyOpening[];
  /** Partitions, as wall segments in world metres. */
  readonly walls?: readonly Omit<InteriorWall, 'id'>[];
  readonly wishes: readonly CozyWish[];
  /** The badge on a finished prompt. */
  readonly icon: string;
}

// --- What counts as what ---------------------------------------------------

const PLANTS = ['plant', 'indoor-palm', 'cactus', 'flowerpot'];
const LIGHTS = ['lamp', 'floor-lamp', 'arc-floor-lamp', 'pendant-light', 'wall-light', 'chandelier', 'candles'];
const SHELVES = ['bookshelf', 'wall-shelf', 'cube-shelving', 'ladder-shelf', 'cabinet'];
const BEDS = ['bed', 'single-bed', 'bunk-bed', 'cot', 'day-bed'];
const KID_BEDS = ['single-bed', 'bunk-bed', 'cot', 'day-bed'];
const TOY_SPOTS = ['toy-box', 'bookshelf', 'cube-shelving', 'ladder-shelf'];
const FRIDGES = ['fridge', 'american-fridge'];
const COOKERS = ['stove', 'oven-tower'];
const TOILETS = ['toilet'];
const BASINS = ['bathroom-sink', 'double-vanity'];
const SEATS = ['sofa', 'loveseat', 'corner-sofa', 'armchair', 'recliner', 'rocking-chair', 'bean-bag', 'chaise-longue'];
const SHOWERS = ['shower', 'corner-shower', 'bathtub', 'freestanding-bath'];
const MIRRORS = ['mirror', 'mirror-cabinet'];
const FLOWERS = ['flowerbed', 'rose-bush', 'tulips', 'sunflower', 'flowerpot', 'bush', 'vegetable-patch'];
const SHADE = ['parasol', 'tree', 'pine-tree'];
const BEDSIDES = ['nightstand', 'side-table'];
const CLOTHES = ['wardrobe', 'chest-of-drawers', 'dresser', 'coat-stand', 'blanket-box'];
const TABLES = ['table', 'dining-table', 'round-dining-table', 'bistro-table', 'farmhouse-table', 'bar-table'];
const TABLE_SEATS = ['chair', 'dining-chair', 'bar-stool', 'bench', 'dining-bench'];
const COFFEE_TABLES = ['coffee-table', 'glass-coffee-table', 'side-table'];

type ThingsWish = Extract<CozyWish, { kind: 'things' }>;

function things(key: CozyThingKey, needs: readonly (readonly string[])[], extra: Pick<ThingsWish, 'count' | 'outside'> = {}): ThingsWish {
  return { kind: 'things', key, needs, ...extra };
}

const plant = things('plant', [PLANTS]);
const light = things('light', [LIGHTS]);
const rug = things('rug', [['rug']]);

export const COZY_PROMPTS = [
  {
    id: 'home-office',
    key: 'HomeOffice',
    width: 3,
    depth: 2,
    floorColor: '#E9DCC9',
    openings: [
      { type: 'door', wall: 'east', along: 0 },
      { type: 'window', wall: 'south', along: -0.5 },
    ],
    wishes: [{ kind: 'wish', id: 'homeOffice' }, light, things('shelf', [SHELVES]), plant],
    icon: '💻',
  },
  {
    id: 'reading-nook',
    key: 'ReadingNook',
    width: 2.5,
    depth: 2.5,
    floorColor: '#D7C4A8',
    openings: [
      { type: 'door', wall: 'south', along: 0.6 },
      { type: 'window', wall: 'west', along: 0 },
    ],
    wishes: [{ kind: 'wish', id: 'readingCorner' }, rug, things('curtains', [['curtains']])],
    icon: '📚',
  },
  {
    id: 'studio-for-one',
    key: 'Studio',
    width: 6,
    depth: 4,
    floorColor: '#EFE6DA',
    openings: [
      { type: 'door', wall: 'north', along: 1.9 },
      { type: 'window', wall: 'north', along: -1.6 },
      { type: 'window', wall: 'west', along: 0 },
      { type: 'window', wall: 'south', along: -1 },
    ],
    // A shower corner in the south-east, open to the room through a 1 m gap.
    walls: [
      { x1: 1.2, z1: 2, x2: 1.2, z2: 0.4 },
      { x1: 1.2, z1: 0.4, x2: 2, z2: 0.4 },
    ],
    wishes: [things('bed', [BEDS]), things('cook', [FRIDGES, COOKERS]), things('wash', [TOILETS, BASINS]), things('sit', [SEATS])],
    icon: '🗝️',
  },
  {
    id: 'kids-corner',
    key: 'KidsCorner',
    width: 3,
    depth: 3,
    floorColor: '#F3E5C8',
    openings: [
      { type: 'door', wall: 'south', along: 0.8 },
      { type: 'window', wall: 'west', along: 0 },
    ],
    wishes: [things('kidBed', [KID_BEDS]), things('toys', [TOY_SPOTS]), rug, light],
    icon: '🧸',
  },
  {
    id: 'garden-nook',
    key: 'GardenNook',
    width: 3,
    depth: 2.5,
    floorColor: '#D9CBB4',
    openings: [
      { type: 'door', wall: 'south', along: 0 },
      { type: 'window', wall: 'east', along: 0 },
    ],
    wishes: [{ kind: 'wish', id: 'gardenSeat' }, things('flowers', [FLOWERS], { outside: true }), things('shade', [SHADE], { outside: true })],
    icon: '🌷',
  },
  {
    id: 'tiny-bathroom',
    key: 'TinyBathroom',
    width: 2,
    depth: 2,
    floorColor: '#E3EEF0',
    openings: [
      { type: 'door', wall: 'west', along: 0 },
      { type: 'window', wall: 'east', along: 0 },
    ],
    wishes: [things('toilet', [TOILETS]), things('basin', [BASINS]), things('shower', [SHOWERS]), things('mirror', [MIRRORS])],
    icon: '🛁',
  },
  {
    id: 'galley-kitchen',
    key: 'Galley',
    width: 4,
    depth: 2.2,
    floorColor: '#E8E2D6',
    openings: [
      { type: 'door', wall: 'west', along: 0 },
      { type: 'window', wall: 'south', along: 0.5 },
    ],
    wishes: [{ kind: 'wish', id: 'kitchenWithWorktop' }, light, plant],
    icon: '🍳',
  },
  {
    id: 'guest-room',
    key: 'GuestRoom',
    width: 3,
    depth: 2.8,
    floorColor: '#EADBD0',
    openings: [
      { type: 'door', wall: 'south', along: 0.9 },
      { type: 'window', wall: 'west', along: 0 },
    ],
    wishes: [things('bed', [BEDS]), things('bedside', [BEDSIDES]), things('clothes', [CLOTHES]), light],
    icon: '🛏️',
  },
  {
    id: 'breakfast-corner',
    key: 'Breakfast',
    width: 2.6,
    depth: 2.4,
    floorColor: '#F1E4CF',
    openings: [
      { type: 'door', wall: 'south', along: 0.6 },
      { type: 'window', wall: 'east', along: 0 },
    ],
    wishes: [things('table', [TABLES]), things('twoSeats', [TABLE_SEATS], { count: 2 }), light, plant],
    icon: '🥐',
  },
  {
    id: 'living-corner',
    key: 'LivingCorner',
    width: 3.5,
    depth: 3,
    floorColor: '#E2D3C1',
    openings: [
      { type: 'door', wall: 'south', along: 1.1 },
      { type: 'window', wall: 'west', along: 0 },
      { type: 'window', wall: 'east', along: 0 },
    ],
    wishes: [things('sit', [SEATS]), things('coffeeTable', [COFFEE_TABLES]), rug, light],
    icon: '🛋️',
  },
] as const satisfies readonly (Omit<CozyPrompt, 'key'> & { key: string })[];

export type CozyPromptKey = (typeof COZY_PROMPTS)[number]['key'];
export type CozyPromptId = (typeof COZY_PROMPTS)[number]['id'];

/** Every prompt, typed as prompts. */
export const COZY_PROMPT_LIST: readonly CozyPrompt[] = COZY_PROMPTS;

/** The prompt with this id, or undefined (an id from a newer version, a typo in a file). */
export function cozyPromptById(id: string): CozyPrompt | undefined {
  return COZY_PROMPT_LIST.find((prompt) => prompt.id === id);
}

/** Whether `id` names a prompt this version knows. */
export function isCozyPromptId(id: unknown): id is CozyPromptId {
  return typeof id === 'string' && cozyPromptById(id) !== undefined;
}

// --- Text ------------------------------------------------------------------

/** The prompt's short name, in the language shown (also its house's name). */
export function cozyName(prompt: Pick<CozyPrompt, 'key'>): string {
  return t(`cozy.p${prompt.key}Name`);
}

/** The prompt's one line, in the language and unit shown. */
export function cozyLine(prompt: Pick<CozyPrompt, 'key' | 'width' | 'depth'>, unit: LengthUnit = getDisplayUnit()): string {
  return t(`cozy.p${prompt.key}Line`, { area: formatArea(prompt.width * prompt.depth, unit) });
}

/** The name a prompt's house is saved under: English, like every saved name. */
export function cozySavedName(prompt: Pick<CozyPrompt, 'key'>): string {
  return ENGLISH.cozy[`p${prompt.key}Name`];
}

/** A cosy house's saved English name shown in the language shown, or null for any other name. */
export function cozyHouseName(name: string): string | null {
  const prompt = COZY_PROMPT_LIST.find((entry) => cozySavedName(entry) === name);
  return prompt ? cozyName(prompt) : null;
}

/** What a "things" wish asks for, in the language shown. */
export function cozyThingLabel(key: CozyThingKey): string {
  return t(`cozy.thing${key.charAt(0).toUpperCase()}${key.slice(1)}` as `cozy.thing${Capitalize<CozyThingKey>}`);
}

// --- The shell -------------------------------------------------------------

/** The catalogue's plain door and window (`FURNITURE_CATALOG`), as the templates place them. */
const OPENING_FIELDS = {
  door: { name: 'Door', width: 0.9, depth: 0.12, height: 2.05, color: '#6D4C41', icon: '🚪', price: 320 },
  window: { name: 'Window', width: 1.2, depth: 0.12, height: 1.2, color: '#90CAF9', icon: '🪟', price: 240 },
} as const;

/** An opening seated on its outer wall the way the opening snap seats one (as `templateOpening` in constants). */
function openingItem(prompt: CozyPrompt, opening: CozyOpening, index: number): FurnitureItem {
  const halfW = prompt.width / 2;
  const halfD = prompt.depth / 2;
  const seat =
    opening.wall === 'north'
      ? { position: { x: opening.along, z: -halfD }, rotation: 0 }
      : opening.wall === 'south'
        ? { position: { x: opening.along, z: halfD }, rotation: Math.PI }
        : opening.wall === 'east'
          ? { position: { x: halfW, z: opening.along }, rotation: -Math.PI / 2 }
          : { position: { x: -halfW, z: opening.along }, rotation: Math.PI / 2 };
  return { id: `cozy-${opening.type}-${index + 1}`, type: opening.type, category: 'structure', ...OPENING_FIELDS[opening.type], ...seat };
}

/**
 * The ready shell a prompt starts from: its room, doors and windows and
 * partitions, no roof (it is decorated from above), no budget, and the
 * prompt itself. Deterministic: the same prompt always gives the same house.
 */
export function cozyLayout(prompt: CozyPrompt): RoomLayout {
  const ground: FloorLayout = {
    id: 'ground',
    name: 'Ground Floor',
    floorColor: prompt.floorColor,
    items: prompt.openings.map((opening, index) => openingItem(prompt, opening, index)),
    ...(prompt.walls ? { interiorWalls: prompt.walls.map((wall, index) => ({ id: `cozy-wall-${index + 1}`, ...wall })) } : {}),
  };
  return {
    name: cozySavedName(prompt),
    width: prompt.width,
    height: prompt.depth,
    floors: [ground],
    cozy: { id: prompt.id },
  };
}

/**
 * Whether `layout` is a prompt's shell as it started, nothing done in it
 * yet: starting another prompt over it asks nothing. The house id is a
 * label, not work, and is left out.
 */
export function isUntouchedCozyShell(layout: RoomLayout): boolean {
  const prompt = layout.cozy ? cozyPromptById(layout.cozy.id) : undefined;
  if (!prompt) return false;
  const { id: _id, ...content } = layout;
  return sortedJson(content) === sortedJson(cozyLayout(prompt));
}

/** JSON with every object's keys sorted: the schema and the store rebuild objects in their own key order. */
function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) return inner;
    const record = inner as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
}

/**
 * The prompt field as loaded from a save, file or link. It REPAIRS, never
 * refuses (see lib/schema.ts): anything that isn't a known prompt is
 * dropped, and the house loads as a free build. Returns `value` itself
 * when it is already clean.
 */
export function repairCozy(value: unknown): LayoutCozy | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { id } = value as { id?: unknown };
  if (!isCozyPromptId(id)) return undefined;
  return Object.keys(value).length === 1 ? (value as LayoutCozy) : { id };
}
