import { isCustomPiece } from './custom-furniture';
import { swingBlockerIds } from './door-clearance';
import { floorKeepOut } from './floor-keep-out';
import { formatArea, getDisplayUnit, type LengthUnit } from './format';
import { footprintArea, hasCollisions } from './geometry';
import { t, type MessageId } from './i18n';
import { listPlain } from './message-lists';
import { isNightLit } from './night-lights';
import { storeyHeight } from './storeys';
import { itemsInZone, zoneArea, zoneRings, type ZoneShape } from './zones';
import type { FootprintBuilding } from './footprint';
import type { FloorLayout, FurnitureItem, RoomLayout, RoomZone, Vec2 } from './types';

/*
 * What a zone is for, and how nice it is (#613). Pure: the Statistics panel
 * shows it, and nothing is stored. A zone's type comes from the furniture
 * standing in it (centre inside, as `itemsInZone`); its score is one star per
 * check met, out of ROOM_CHECKS.length.
 */

export type RoomType = 'bathroom' | 'kitchen' | 'bedroom' | 'living' | 'dining' | 'study';

/** Each type's name in the language shown, read when shown. */
export const ROOM_TYPE_LABELS: Readonly<Record<RoomType, string>> = {
  get bathroom() {
    return t('game.roomBathroom');
  },
  get kitchen() {
    return t('game.roomKitchen');
  },
  get bedroom() {
    return t('game.roomBedroom');
  },
  get living() {
    return t('game.roomLiving');
  },
  get dining() {
    return t('game.roomDining');
  },
  get study() {
    return t('game.roomStudy');
  },
};

/**
 * First match wins, so a bedroom with a desk is a bedroom and a kitchen with
 * a dining table a kitchen. Each rule lists what the room needs: every group,
 * and any one type out of each group.
 */
const ROOM_RULES: ReadonlyArray<{ type: RoomType; needs: ReadonlyArray<readonly string[]> }> = [
  // Catalogue II (#1033): the double vanity is a basin; the American fridge, oven tower, island and corner counter count as their kind.
  { type: 'bathroom', needs: [['toilet'], ['bathroom-sink', 'double-vanity']] },
  { type: 'kitchen', needs: [['fridge', 'american-fridge'], ['stove', 'oven-tower'], ['counter', 'kitchen-sink', 'kitchen-island', 'corner-counter']] },
  { type: 'bedroom', needs: [['bed',
    // Catalogue II (#1032)
    'single-bed', 'bunk-bed', 'cot', 'day-bed', 'wall-bed']] },
  { type: 'living', needs: [['sofa', 'loveseat', 'corner-sofa']] },
  { type: 'dining', needs: [['dining-table', 'round-dining-table', 'farmhouse-table']] },
  { type: 'study', needs: [['desk']] },
];

/** The room the furniture makes, or null when it doesn't make one yet. */
export function classifyRoom(items: readonly Pick<FurnitureItem, 'type'>[]): RoomType | null {
  const types = new Set(items.map((item) => item.type));
  const rule = ROOM_RULES.find(({ needs }) => needs.every((group) => group.some((type) => types.has(type))));
  return rule?.type ?? null;
}

/**
 * Whether a room's furniture holds what a room of the type needs (every
 * group of its rule), whatever else stands there: a bathroom with a fridge
 * in it is still somewhere a bathroom's fixtures are (#1107).
 */
export function roomHolds(type: RoomType, items: readonly Pick<FurnitureItem, 'type'>[]): boolean {
  const rule = ROOM_RULES.find((entry) => entry.type === type);
  if (!rule) return false;
  const types = new Set(items.map((item) => item.type));
  return rule.needs.every((group) => group.some((needed) => types.has(needed)));
}

export type RoomCheckKey = 'decor' | 'window' | 'lamp' | 'clear' | 'space';

/** The checks a room is scored on, one star each, with what the player is told it wants ("For more stars: …"). */
export const ROOM_CHECKS: ReadonlyArray<{ key: RoomCheckKey; label: string }> = (
  [
    ['decor', 'game.checkDecor'],
    ['window', 'game.checkWindow'],
    ['lamp', 'game.checkLamp'],
    ['clear', 'game.checkClear'],
    ['space', 'game.checkSpace'],
  ] as const satisfies ReadonlyArray<readonly [RoomCheckKey, MessageId]>
).map(([key, id]) => ({
  key,
  get label() {
    return t(id);
  },
}));

/** Floor per piece of decor the decor check asks for. */
export const DECOR_AREA_PER_PIECE = 10;

/** Which part of the space check a room fails (#917): too much floor covered, furniture in a door's swing, or both. */
export type SpaceShortfall = 'crowded' | 'swing' | 'both';

const SPACE_LABELS: Readonly<Record<SpaceShortfall, MessageId>> = {
  crowded: 'game.spaceCrowded',
  swing: 'game.spaceSwing',
  both: 'game.checkSpace',
};

/**
 * A check's label in the unit shown (#725): the decor rule's area is in m²
 * or sq ft. The space check names the part a room fails, when told (#917).
 */
export function roomCheckLabel(
  check: { key: RoomCheckKey; label: string },
  unit: LengthUnit = getDisplayUnit(),
  space?: SpaceShortfall
): string {
  if (check.key === 'space' && space) return t(SPACE_LABELS[space]);
  return check.key === 'decor' && unit === 'imperial' ? t('game.checkDecorArea', { area: formatArea(DECOR_AREA_PER_PIECE, unit) }) : check.label;
}
/** Most of a room's floor its furniture may cover and still score. */
export const MAX_ROOM_COVERAGE = 0.7;
/** How far off a zone's edge a window still counts as on that wall: a wall's half-thickness and a hand-drawn zone's slack. */
export const WINDOW_EDGE_REACH = 0.5;

export interface RoomScore {
  type: RoomType | null;
  /** Checks met, 0 to ROOM_CHECKS.length; 0 for a room with no type. */
  stars: number;
  /** The checks not met, in ROOM_CHECKS order; empty for a room with no type. */
  missing: readonly RoomCheckKey[];
  /** Set only when `space` is missing: which part of it the room fails (#917). */
  space?: SpaceShortfall;
}

export interface ScoreZoneInput {
  zone: ZoneShape;
  /** Everything on the zone's storey. */
  floorItems: readonly FurnitureItem[];
  /** The zone's floor, less the porch and stairwells, in m² (`zoneArea`). */
  area: number;
  /** Whether an item collides where it stands (`hasCollisions` with the storey's context). */
  collides(item: FurnitureItem): boolean;
  /** Ids of the storey's items standing in a door's swing (`swingBlockerIds`); worked out from `floorItems` when absent. */
  swingBlockers?: ReadonlySet<string>;
  /** The footprint, for those: which side of an outer wall a barn door slides along (#1034). */
  building?: FootprintBuilding;
}

/**
 * Whether `p` lies on one of the zone's own edges: within `reach` of the
 * edge and alongside it, not out past either end. A window past a corner
 * is on the neighbour's wall, however close (holes' edges count too).
 */
export function onZoneEdge(zone: ZoneShape, p: Vec2, reach: number): boolean {
  return zoneRings(zone).some((ring) =>
    ring.some((a, i) => {
      const b = ring[(i + 1) % ring.length]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length === 0) return false;
      const along = ((p.x - a.x) * dx + (p.z - a.z) * dz) / length;
      const across = Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / length;
      return along >= 0 && along <= length && across <= reach;
    })
  );
}

/** The type and score of one zone. A zone the furniture doesn't make a room of isn't scored. */
export function scoreZone({ zone, floorItems, area, collides, swingBlockers, building }: ScoreZoneInput): RoomScore {
  const inside = itemsInZone(zone, floorItems);
  const type = classifyRoom(inside);
  if (type === null) return { type, stars: 0, missing: [] };
  // The player's own pieces (#1110) are priced to taste: they earn no decor star.
  const decor = inside.filter((item) => item.category === 'decor' && !isCustomPiece(item)).length;
  // A rug lies under the furniture: it takes no room to move. Nor is there
  // room to move where a door can't open for the furniture in its swing (#917).
  const crowded = !(area > 0 && footprintArea(inside.filter((item) => item.type !== 'rug')) < area * MAX_ROOM_COVERAGE);
  const swing = inSwing(inside, swingBlockers ?? swingBlockerIds(floorItems, building));
  const met: Record<RoomCheckKey, boolean> = {
    decor: decor >= Math.max(1, Math.ceil(area / DECOR_AREA_PER_PIECE)),
    window: floorItems.some(
      (item) => item.type === 'window' && item.position !== undefined && onZoneEdge(zone, item.position, WINDOW_EDGE_REACH)
    ),
    lamp: inside.some((item) => item.category !== 'outdoor' && isNightLit(item.type)),
    clear: !inside.some(collides),
    space: !crowded && !swing,
  };
  const missing = ROOM_CHECKS.filter((check) => !met[check.key]).map((check) => check.key);
  const space: SpaceShortfall | null = crowded && swing ? 'both' : crowded ? 'crowded' : swing ? 'swing' : null;
  return { type, stars: ROOM_CHECKS.length - missing.length, missing, ...(space ? { space } : {}) };
}

function inSwing(items: readonly FurnitureItem[], blockers: ReadonlySet<string>): boolean {
  return blockers.size > 0 && items.some((item) => blockers.has(item.id));
}

export interface HouseRoomScore extends RoomScore {
  floorIndex: number;
  zone: RoomZone;
}

/** A storey's scores, kept while the storey and what its collisions read are unchanged. */
const floorCache = new WeakMap<FloorLayout, { key: string; scores: HouseRoomScore[] }>();

/** What the editor already knows about the active storey's collisions (its `collidingIds`). */
export interface KnownCollisions {
  floorIndex: number;
  ids: ReadonlySet<string>;
}

/**
 * Every zone of the house, typed and scored. Collisions are checked the way
 * the editor checks them (porch, stairwell and cut-out keep-out, interior
 * walls, storey height), but only for the items standing in a zone. The
 * active storey's come from `known`, the set the editor keeps anyway; any
 * other storey costs a collision pass, so one an edit didn't touch is
 * answered from a cache.
 */
export function houseRoomScores(layout: RoomLayout, known?: KnownCollisions): HouseRoomScore[] {
  return layout.floors.flatMap((_floor, floorIndex) => storeyScores(layout, floorIndex, known));
}

/**
 * The zones the furniture makes a room of, house-wide, typed and scored: the
 * room goals (#903) and the challenge briefs (#909) read them. Kept per
 * layout, so the goals share one pass; `houseRoomScores` keeps each storey by
 * identity, so an edit re-scores only the storey it changed.
 */
const furnishedCache = new WeakMap<RoomLayout, readonly HouseRoomScore[]>();

/**
 * `known`: the editor's collisions on the active storey, as for
 * `houseRoomScores`. Pass them wherever the editor has them: the first call
 * for a layout is the one kept.
 */
export function furnishedRooms(layout: RoomLayout, known?: KnownCollisions): readonly HouseRoomScore[] {
  let rooms = furnishedCache.get(layout);
  if (!rooms) {
    rooms = houseRoomScores(layout, known).filter((room) => room.type !== null);
    furnishedCache.set(layout, rooms);
  }
  return rooms;
}

/**
 * The active storey's zones alone, with the editor's collisions (#905): what
 * the on-screen plan writes under each zone's name, at no collision pass.
 */
export function activeStoreyRoomScores(layout: RoomLayout, known: KnownCollisions): ReadonlyMap<string, RoomScore> {
  return new Map(storeyScores(layout, known.floorIndex, known).map((score) => [score.zone.id, score]));
}

/** "Kitchen · ★★★☆☆": a scored room's type and stars, as the plan writes it under the zone name (#905). */
export function roomScoreLine(score: Pick<RoomScore, 'type' | 'stars'>): string | null {
  if (score.type === null) return null;
  const stars = Math.max(0, Math.min(ROOM_CHECKS.length, score.stars));
  return t('game.roomScoreLine', { room: ROOM_TYPE_LABELS[score.type], stars: `${'★'.repeat(stars)}${'☆'.repeat(ROOM_CHECKS.length - stars)}` });
}

/** "For more stars: a lamp for the night, no collisions": what a room lacks, or null when it lacks nothing (#905). */
export function moreStarsHint(missing: readonly RoomCheckKey[], unit: LengthUnit = getDisplayUnit(), space?: SpaceShortfall): string | null {
  const labels = ROOM_CHECKS.filter((check) => missing.includes(check.key)).map((check) => roomCheckLabel(check, unit, space));
  return labels.length === 0 ? null : t('game.moreStars', { checks: listPlain(labels) });
}

/**
 * A storey's swing blockers (#917), kept while its items and the footprint
 * are unchanged: the plan asks on every repaint. The footprint says which
 * side of an outer wall a barn door slides along (#1034).
 */
const swingCache = new WeakMap<readonly FurnitureItem[], { building: string; blockers: ReadonlySet<string> }>();

function storeySwingBlockers(items: readonly FurnitureItem[], building: FootprintBuilding): ReadonlySet<string> {
  const key = JSON.stringify([building.width, building.height, building.cutout ?? null]);
  const cached = swingCache.get(items);
  if (cached?.building === key) return cached.blockers;
  const blockers = swingBlockerIds(items, building);
  swingCache.set(items, { building: key, blockers });
  return blockers;
}

function storeyScores(layout: RoomLayout, floorIndex: number, known: KnownCollisions | undefined): HouseRoomScore[] {
  const floor = layout.floors[floorIndex];
  const zones = floor?.zones ?? [];
  if (!floor || zones.length === 0) return [];
  const keepOut = floorKeepOut(layout, floorIndex);
  const score = (collides: (item: FurnitureItem) => boolean): HouseRoomScore[] => {
    const swingBlockers = storeySwingBlockers(floor.items, { width: layout.width, height: layout.height, cutout: layout.cutout });
    return zones.map((zone) => ({
      floorIndex,
      zone,
      ...scoreZone({ zone, floorItems: floor.items, area: zoneArea(zone, keepOut), collides, swingBlockers }),
    }));
  };
  if (known?.floorIndex === floorIndex) return score((item) => known.ids.has(item.id));
  const key = JSON.stringify([floorIndex, layout.width, layout.height, keepOut]);
  const cached = floorCache.get(floor);
  if (cached?.key === key) return cached.scores;
  const context = { keepOut, interiorWalls: floor.interiorWalls, storeyHeight: storeyHeight(floor) };
  const scores = score((item) => hasCollisions(item, floor.items, layout.width, layout.height, context));
  floorCache.set(floor, { key, scores });
  return scores;
}
