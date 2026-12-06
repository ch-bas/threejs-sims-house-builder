import { askConfirm } from './confirm-dialog';
import { isUntouchedCozyShell } from './cozy-prompts';
import { createChannel } from './editor-notices';
import { t } from './i18n';
import { INITIAL_LAYOUT } from './initial-layout';
import { recordSnapshot } from './version-history';
import type { ConfirmOptions } from './confirm-dialog';
import type { RoomLayout } from './types';

/**
 * Top-level fields that are not work: the name and id are labels, and the
 * floor-plan opacity and fit only style an image (the image itself counts).
 */
const NOT_WORK = new Set<string>(['id', 'name', 'floorPlanOpacity', 'floorPlanFitMode']);

/** Absent for comparison: undefined, and an empty list or object left behind by edits. */
function isEmptyValue(value: unknown): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'object' && value !== null && Object.keys(value).length === 0;
}

/**
 * Structural equality over JSON-shaped data. A key holding `undefined`, `[]`
 * or `{}` counts as absent — drawing a wall and deleting it leaves an empty
 * list, which is not work.
 */
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (isEmptyValue(a) && isEmptyValue(b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => sameData(value, b[index]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (!sameData(left[key], right[key])) return false;
  }
  return true;
}

/**
 * True for a house nobody has worked on: the initial layout, give or take a
 * name (#346). Compared field by field against `INITIAL_LAYOUT` rather than
 * against a hand-picked list of "work" fields, so zones, colours, the room
 * size, the roof, storey heights — and any field added later — all count.
 */
export function isUntouched(layout: RoomLayout): boolean {
  // Legacy single-floor saves carry no roof; they start from the default one.
  const candidate: RoomLayout = layout.roof ? layout : { ...layout, roof: INITIAL_LAYOUT.roof! };
  const keys = new Set([...Object.keys(candidate), ...Object.keys(INITIAL_LAYOUT)]);
  for (const key of keys) {
    if (NOT_WORK.has(key)) continue;
    if (!sameData(candidate[key as keyof RoomLayout], INITIAL_LAYOUT[key as keyof RoomLayout])) return false;
  }
  return true;
}

/**
 * Whether a restore point of `layout` keeps anything: not for an untouched
 * house, nor for a cosy prompt's shell nothing was done in (#1124), which
 * its prompt rebuilds as it was.
 */
export function worthARestorePoint(layout: RoomLayout): boolean {
  return !isUntouched(layout) && !isUntouchedCozyShell(layout);
}

const houseReplaced = createChannel<void>();
/** The house each whole-house load replaces (#1113): an open design option is stored and let go. */
const houseReplacedBy = createChannel<RoomLayout | null>();

/** Runs as a whole-house load starts, with the outgoing house (null when there is none). */
export function subscribeHouseReplacedBy(listener: (outgoing: RoomLayout | null) => void): () => void {
  return houseReplacedBy.subscribe(listener);
}

// --- #936 plan image store ---
/**
 * The saved house while it waits for its floor-plan image (#936): the screen
 * shows a placeholder lot, but this is the house a load would replace, so
 * the question and the restore point are about it.
 */
let openingHouse: RoomLayout | null = null;

/** The saved house is opening (or no longer: null). */
export function setOpeningHouse(house: RoomLayout | null): void {
  openingHouse = house;
}

/** The saved house still opening, if any: a mode switch (#1036) waits for it. */
export function openingHouseNow(): RoomLayout | null {
  return openingHouse;
}
// --- end #936 ---

/** Runs whenever a whole-house load starts: a note about the last load is out of date (#647). */
export function subscribeHouseReplaced(listener: () => void): () => void {
  return houseReplaced.subscribe(listener);
}

/**
 * Take a forced restore point of the design that is about to be replaced
 * wholesale — share link, library/template load, History restore, JSON
 * import, cross-tab adopt (#298). The autosave cadence alone can leave the
 * outgoing design up to five minutes stale in the ring, or absent from it
 * entirely. Each load path calls this exactly once, in the handler that
 * applies the new layout (#352).
 *
 * Empty houses are skipped so first-run users don't fill the ring with
 * blanks. Never throws: a failed snapshot must not block the replacement.
 */
export function snapshotBeforeReplace(shownOutgoing: RoomLayout | null | undefined): void {
  // A saved house still opening is the one replaced (#936), not the placeholder.
  const outgoing = openingHouse ?? shownOutgoing;
  houseReplaced.emit();
  houseReplacedBy.emit(outgoing ?? null);
  if (!outgoing) return;
  try {
    if (!worthARestorePoint(outgoing)) return;
    recordSnapshot(outgoing, { force: true });
  } catch (error) {
    console.warn('Failed to record a restore point:', error);
  }
}

/**
 * The one confirm every whole-house replacement asks before it runs —
 * template, library, paste-board, History restore, JSON import (#364).
 * `incoming` names what replaces the house ("the Bedroom template"), or is
 * the whole question as one translated sentence (`{ title }`, #1040). Asks
 * only when the current house holds work; an untouched one is replaced
 * silently. Resolves with whether to go ahead; the in-app question is modal
 * (#649), so the house it asked about is still the one on screen.
 */
export function confirmReplace(
  current: RoomLayout,
  incoming: string | { readonly title: string },
  {
    note = '',
    ask = askConfirm,
  }: {
    /** Appended to the question's body: the hard budget's sell-back (#691). */
    note?: string;
    ask?: (question: ConfirmOptions) => Promise<boolean>;
  } = {}
): Promise<boolean> {
  // A saved house still opening is the current one (#936): undo can't bring it back.
  const opening = openingHouse;
  if (isUntouched(opening ?? current)) return Promise.resolve(true);
  return ask({
    title: typeof incoming === 'string' ? t('notices.replaceTitle', { incoming }) : incoming.title,
    body: opening ? t('notices.replaceBodyOpening', { note }) : t('notices.replaceBody', { note }),
    confirmLabel: t('notices.replaceConfirm'),
  });
}
