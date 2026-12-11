import { sameFloor } from './history-floor';
import { t, type MessageId } from './i18n';
import { floorLabel, itemLabel, shownHouseName } from './i18n/names';
import type { FloorLayout, FurnitureItem, RoomLayout } from './types';

// What an undo or redo step does, for the toolbar's tooltip (#625). Worked out
// from the two snapshots rather than recorded with each action, like the floor
// an undo lands on (lib/history-floor): a history step can merge several
// actions inside the debounce window, and the difference is what it undoes.

type Verb = 'move' | 'turn' | 'resize' | 'recolour' | 'lock' | 'unlock' | 'group' | 'ungroup' | 'edit';

/** One verb per item: a drag also locks, a wall settle also turns, and "move" is what the player did. */
function itemVerb(before: FurnitureItem, after: FurnitureItem): Verb {
  if (before.position?.x !== after.position?.x || before.position?.z !== after.position?.z) return 'move';
  if (before.rotation !== after.rotation || before.mirrored !== after.mirrored) return 'turn';
  if (before.width !== after.width || before.depth !== after.depth || before.height !== after.height) return 'resize';
  if (before.color !== after.color) return 'recolour';
  if (before.locked !== after.locked) return after.locked ? 'lock' : 'unlock';
  if (before.groupId !== after.groupId) return after.groupId ? 'group' : 'ungroup';
  return 'edit';
}

const VERB_STEPS: Readonly<Record<Verb | 'add' | 'remove', MessageId>> = {
  move: 'editor.stepMove',
  turn: 'editor.stepTurn',
  resize: 'editor.stepResize',
  recolour: 'editor.stepRecolour',
  lock: 'editor.stepLock',
  unlock: 'editor.stepUnlock',
  group: 'editor.stepGroup',
  ungroup: 'editor.stepUngroup',
  edit: 'editor.stepEdit',
  add: 'editor.stepAdd',
  remove: 'editor.stepRemove',
};

/** "move Sofa", "move 2 items on Ground": a verb, what it did it to, and the storey (`floor`) when there are several. */
function step(verb: Verb | 'add' | 'remove', items: readonly FurnitureItem[], floor: string | undefined): string {
  const [only] = items;
  const target = items.length === 1 && only ? { item: itemLabel(only) } : { count: items.length };
  return t(VERB_STEPS[verb], { ...target, ...(floor === undefined ? {} : { floor }) });
}

/** A storey-wide step, with the storey when there are several. */
function floorStep(id: MessageId, floor: string | undefined): string {
  return t(id, floor === undefined ? {} : { floor });
}

/** The change inside one storey, or null when only its other fields changed. */
function describeItems(before: FloorLayout, after: FloorLayout, floor: string | undefined): string | null {
  if (before.items === after.items) return null;
  const oldById = new Map(before.items.map((item) => [item.id, item]));
  const newIds = new Set(after.items.map((item) => item.id));
  const added = after.items.filter((item) => !oldById.has(item.id));
  const removed = before.items.filter((item) => !newIds.has(item.id));
  const changed = after.items.flatMap((item) => {
    const old = oldById.get(item.id);
    return old && old !== item ? [{ item, old, verb: itemVerb(old, item) }] : [];
  });
  // Rotating a selection orbits its members too, so each reads as a move.
  if (added.length === 0 && removed.length === 0 && changed.length > 1 && changed.every(({ item, old }) => item.rotation !== old.rotation)) {
    return step('turn', changed.map((entry) => entry.item), floor);
  }
  if (added.length > 0 && removed.length === 0 && changed.length === 0) return step('add', added, floor);
  if (removed.length > 0 && added.length === 0 && changed.length === 0) return step('remove', removed, floor);
  const [first] = changed;
  if (first && added.length === 0 && removed.length === 0 && changed.every((entry) => entry.verb === first.verb)) {
    return step(first.verb, changed.map((entry) => entry.item), floor);
  }
  const touched = [...added, ...removed, ...changed.map((entry) => entry.item)];
  return touched.length > 0 ? step('edit', touched, floor) : null;
}

/** A storey change that touched no item. */
function describeFloorFields(before: FloorLayout, after: FloorLayout, floor: string | undefined): string {
  if (before.interiorWalls !== after.interiorWalls) return floorStep('editor.stepWalls', floor);
  if (before.hiddenWalls !== after.hiddenWalls) return floorStep('editor.stepWallShown', floor);
  if (before.zones !== after.zones) return floorStep('editor.stepZones', floor);
  if (before.dimensions !== after.dimensions) return floorStep('editor.stepDimension', floor);
  if (before.notes !== after.notes) return floorStep('planNotes.stepNote', floor);
  if (before.height !== after.height) return floorStep('editor.stepStoreyHeight', floor);
  const finishes = before.floorColor !== after.floorColor || before.floorPattern !== after.floorPattern;
  const walls = before.wallPattern !== after.wallPattern || before.wallColors !== after.wallColors || before.facade !== after.facade;
  if (finishes || walls) return floorStep('editor.stepFinish', floor);
  return floorStep('editor.stepFloorEdit', floor);
}

function describeFloors(before: RoomLayout, after: RoomLayout): string | null {
  const oldIds = new Set(before.floors.map((floor) => floor.id));
  const newIds = new Set(after.floors.map((floor) => floor.id));
  const added = after.floors.filter((floor) => !oldIds.has(floor.id));
  const removed = before.floors.filter((floor) => !newIds.has(floor.id));
  if (added.length === 0 && removed.length === 0) {
    const reordered = after.floors.some((floor, index) => floor.id !== before.floors[index]?.id);
    return reordered ? t('editor.stepReorderFloors') : null;
  }
  const [one] = added.length === 1 && removed.length === 0 ? added : [];
  if (one) return t('editor.stepAddFloor', { name: one.name });
  const [gone] = removed.length === 1 && added.length === 0 ? removed : [];
  return gone ? t('editor.stepRemoveFloor', { name: gone.name }) : t('editor.stepChangeFloors');
}

/**
 * The step from `before` to `after` as a phrase for "Undo: …": what changed
 * in the house, with the storey named when there are several. Null when the
 * two are the same object.
 */
export function describeLayoutChange(before: RoomLayout, after: RoomLayout): string | null {
  if (before === after) return null;
  if (before.id !== undefined && after.id !== undefined && before.id !== after.id) return t('editor.stepLoad', { name: shownHouseName(after.name, after.commission, after.challenge, after.cozy) });
  // Named first: a cut also moves what stood in the corner, and that isn't what the player did.
  if (before.cutout !== after.cutout) return t('editor.stepHouseShape');
  // So is a resize: it brings in what would stand past the new walls (#1138).
  if (before.width !== after.width || before.height !== after.height) return t('editor.stepResizeHouse');
  const floors = describeFloors(before, after);
  if (floors) return floors;

  const changed = after.floors.flatMap((floor) => {
    const old = before.floors.find((candidate) => candidate.id === floor.id);
    return old && !sameFloor(old, floor) ? [{ old, floor }] : [];
  });
  const [only] = changed;
  if (only && changed.length === 1) {
    const where = after.floors.length > 1 ? floorLabel(only.floor) : undefined;
    const items = describeItems(only.old, only.floor, where);
    if (items) return items;
    if (only.old.name !== only.floor.name) return t('editor.stepRenameFloor', { name: only.floor.name });
    return describeFloorFields(only.old, only.floor, where);
  }
  if (changed.length > 1) return t('editor.stepSeveralFloors');
  if (before.name !== after.name) return t('editor.stepRenameHouse');
  if (before.roof !== after.roof) return t('editor.stepRoof');
  if (before.grounds !== after.grounds) return t('editor.stepGrounds');
  if (before.takeoff !== after.takeoff) return t('takeoff.stepRates');
  return t('editor.stepHouse');
}
