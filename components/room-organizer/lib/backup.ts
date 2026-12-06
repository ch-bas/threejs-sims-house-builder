import { APP_MODE_KEY, parseStoredAppMode, readAppMode } from './career/app-mode';
import { careerForBackup, loadCareer, mergeCareer, parseCareer, saveCareer } from './career/career-store';
import { getShownMode, MAIN_MODE_KEY, readModeStamp } from './career/mode-guard';
import { hasParkedHouse, parkedHouseKey, readParkedHouse, storedModeHouses } from './career/mode-houses';
import { FAVOURITES_KEY, RECENT_PIECES_KEY } from './catalogue-picks';
import { STORAGE_KEY } from './constants';
import { COZY_FINISHED_KEY, resetCozyFinishedCache } from './cozy-finished';
import { importCustomSets, listCustomSets, parseCustomSet, type CustomFurnitureSet } from './custom-sets';
import { importOptionSets, parseBackupOptionSets, readOptionSetsForBackup, type OptionSet } from './design-options';
import { GARDEN_STORAGE_KEY, parseGardens, serialiseGardens } from './garden-care';
import { t } from './i18n';
import { houseLabel } from './i18n/names';
import {
  LIBRARY_KEY_PREFIX,
  batchLibraryChanges,
  countUnreadableSavedLayouts,
  keepRoomShortfall,
  layoutSlugExists,
  listSavedLayouts,
  loadNamedLayout,
  saveNamedLayout,
} from './library';
import { listPlain, listSemicolon, sentences } from './message-lists';
import { importMyFurniture, isKeptPieceEntry, myFurnitureForBackup, parseMyPiece, type MyPiece } from './my-furniture';
import { importReceivedLayouts, listReceivedLayouts } from './pasteboard';
import {
  MAX_RECOVERY_COPIES,
  RECOVERY_STORAGE_KEY,
  localStorageOrNull,
  readRecoveryCopies,
  sameLayoutContent,
} from './persistence';
import { PLAN_IMAGE_WAIT_MS, comparablePlanImage, heldPlanImages, isPlanImageRef, storePlanImage, within } from './plan-image-ref';
import { isUntouched } from './restore-point';
import { parseStoredLayout } from './schema';
import { parseBackupShoppingLists, restoreShoppingLists, shoppingListsForBackup, type StoredLists } from './shopping-marks';
import { userImageRefsInJson } from './user-images';
import {
  MAX_STORAGE_ENTRY_CHARS,
  VERSION_HISTORY_STORAGE_KEY,
  importKeptVersions,
  setItemEvictingSnapshots,
  importSnapshots,
  listSnapshots,
  readKeptEntriesForBackup,
} from './version-history';
import type { AppMode, CareerState } from './career/types';
import type { RoomLayout } from './types';

/**
 * One-file backup of everything the editor keeps in this browser (#620): the
 * open house, the library, restore points, recovery copies, received houses,
 * custom sets and settings. localStorage lives in one browser profile, on an
 * origin shared with other projects; clearing site data loses all of it.
 *
 * A file is validated whole before anything is written: every house goes
 * through `parseStoredLayout`, every set through `parseCustomSet`, settings
 * through an allow-list. Restoring only adds: it never replaces or deletes
 * anything this browser holds, and never touches the open house.
 */

export const BACKUP_FORMAT = 'house-builder-backup';
/** Bumped when the bundle changes shape; a newer file is refused, not misread. */
export const BACKUP_VERSION = 1;

/**
 * The preference keys a backup carries, and the only keys a restore writes
 * besides the parts above. An explicit list: a crafted file must not plant
 * arbitrary keys, nor reach the main save or another site's data.
 */
export const BACKUP_SETTINGS_KEYS: readonly string[] = [
  'standalone-room-organizer-achievements',
  // Game or Home builder (#1036); restored only where none is stored.
  APP_MODE_KEY,
  // The cosy prompts finished (#1124); read back validated.
  COZY_FINISHED_KEY,
  'standalone-room-organizer-first-steps',
  'standalone-room-organizer-recent-colors',
  'standalone-room-organizer-sidebar-tab',
  'standalone-room-organizer-welcome-dismissed',
  // The catalogue's favourites and recent pieces (#1116), validated where they are read.
  FAVOURITES_KEY,
  RECENT_PIECES_KEY,
  // The growing gardens (#1122); restored only where none is stored, read back validated.
  GARDEN_STORAGE_KEY,
];

/**
 * The settings a Replace restore (#707) makes match the file: all but the
 * mode (#1036). The mode belongs with the save's mode stamp and the parked
 * houses, which a Replace leaves alone, so it follows the house on screen.
 */
export const REPLACE_SETTINGS_KEYS: readonly string[] = BACKUP_SETTINGS_KEYS.filter((key) => key !== APP_MODE_KEY);

/** Settings values are small preferences; anything bigger isn't one. */
const MAX_SETTING_CHARS = 16 * 1024;

export interface BackupLibraryEntry {
  name: string;
  savedAt: number;
  layout: unknown;
}

export interface BackupReceivedEntry {
  name: string;
  receivedAt: number;
  layout: unknown;
}

export interface BackupRecoveryCopy {
  savedAt: number | null;
  /** Kept as stored: a recovery copy is a house that may not open. */
  raw: string;
}

/** The file, as written. */
export interface BackupBundle {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  /** The open house, or null when there was none. */
  main: unknown;
  library: BackupLibraryEntry[];
  /** The restore-point ring's entries, as stored. */
  restorePoints: unknown[];
  /**
   * Kept versions (#935), with their names and when they were kept. Files
   * written before it lack the part, which reads as empty; an older editor
   * ignores it.
   */
  keptVersions: unknown[];
  recoveryCopies: BackupRecoveryCopy[];
  received: BackupReceivedEntry[];
  customSets: unknown[];
  settings: Record<string, string>;
  /**
   * The images restore points and kept versions name by ref (#936), by ref,
   * each once: their entries carry refs only (the quota), so the file carries
   * the images beside them. Files without it read as none; an older editor
   * ignores it.
   */
  planImages?: Record<string, string>;
  /**
   * The house the other mode keeps (#1036), as stored. Files written before
   * it lack the part, which reads as empty; an older editor ignores it.
   */
  modeHouses?: { mode: AppMode; layout: unknown }[];
  /** Which mode the main house belongs to (#1036); files before it lack it (the stored mode is used). */
  mainMode?: AppMode;
  /**
   * The architect career (#1025), as stored; absent when there is none.
   * Files written before it lack the part; an older editor ignores it.
   */
  career?: unknown;
  /**
   * My furniture (#1110), as stored: the readable pieces, then entries this
   * version can't read, verbatim. Absent when there is none. Files written
   * before it lack the part; an older editor ignores it.
   */
  myFurniture?: unknown[];
  /**
   * The shopping list's ticks and notes (#1127), per house id, as stored:
   * their own part, not a setting, so the settings' size cap never drops
   * them. Absent when there are none; an older editor ignores it.
   */
  shoppingLists?: unknown;
  /**
   * Design options (#1113), every house's set as stored, the open option's
   * slot holding the house on screen. Files before it lack the part; an
   * older editor ignores it.
   */
  designOptions?: unknown[];
}

type BackupPart = 'library' | 'restorePoints' | 'keptVersions' | 'recoveryCopies' | 'received' | 'customSets' | 'modeHouses' | 'myFurniture';

/** A file read and validated: what a restore works from. */
export interface ParsedBackup {
  exportedAt: number;
  house: RoomLayout | null;
  /** `stored`: the house as the file holds it, already validated; `layout`: as it opens. */
  library: { name: string; savedAt: number; stored: RoomLayout; layout: RoomLayout }[];
  /** Entries whose layout passed the schema; `importSnapshots` reads them again. */
  restorePoints: unknown[];
  /** Kept versions whose layout passed the schema; `importKeptVersions` reads them again. */
  keptVersions: unknown[];
  recoveryCopies: BackupRecoveryCopy[];
  received: { name: string; receivedAt: number; layout: RoomLayout }[];
  customSets: CustomFurnitureSet[];
  settings: Record<string, string>;
  /** Images restore points and kept versions name (#936), by ref; stored before they are restored. */
  planImages: Record<string, string>;
  /** The other mode's houses (#1036): `stored` as the file holds it, `layout` as it opens. */
  modeHouses: { mode: AppMode; stored: RoomLayout; layout: RoomLayout }[];
  /** The mode the main house belongs to, or null when the file can't say. */
  mainMode: AppMode | null;
  /** The career the file holds, validated (#1025); absent when it holds none. */
  career?: CareerState;
  /** My furniture (#1110), validated; absent when the file holds none. */
  myFurniture?: MyPiece[];
  /** Entries of My furniture this version can't read (a newer one's), carried verbatim to storage; absent when none. */
  myFurnitureKept?: unknown[];
  /** The shopping list's ticks and notes the file holds (#1127), validated; absent when none. */
  shoppingLists?: StoredLists;
  /** Design option sets (#1113), validated; absent or empty when the file holds none. */
  designOptions?: OptionSet[];
  /** Entries, or parts of the wrong shape, that failed validation and are left out. */
  invalid: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function readKey(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * Everything stored, as one bundle. `current` is the house on screen: the
 * autosave can be a debounce behind it, and the backup must hold the latest.
 */
export function createBackup(current: RoomLayout | null, now: number = Date.now()): BackupBundle {
  const storage = localStorageOrNull();
  const library: BackupLibraryEntry[] = [];
  for (const entry of listSavedLayouts()) {
    // The blob as stored, not as loaded: fields a load repairs or this
    // version doesn't know survive the round trip. One that doesn't open is
    // left out (`libraryHousesLeftOut`).
    const layout = parseJson(readKey(storage, `${LIBRARY_KEY_PREFIX}${entry.id}`));
    if (parseStoredLayout(layout)) library.push({ name: entry.name, savedAt: entry.savedAt, layout });
  }
  const ring = parseJson(readKey(storage, VERSION_HISTORY_STORAGE_KEY));
  const settings: Record<string, string> = {};
  for (const key of BACKUP_SETTINGS_KEYS) {
    const value = readKey(storage, key);
    if (value !== null) settings[key] = value;
  }
  const career = careerForBackup();
  const myFurniture = myFurnitureForBackup();
  const shoppingLists = shoppingListsForBackup(storage);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    main: current ?? parseJson(readKey(storage, STORAGE_KEY)),
    library,
    restorePoints: Array.isArray(ring) ? ring : [],
    keptVersions: storage ? readKeptEntriesForBackup(storage) : [],
    recoveryCopies: readRecoveryCopies().map(({ savedAt, raw }) => ({ savedAt, raw })),
    received: listReceivedLayouts().map(({ name, receivedAt, layout }) => ({ name, receivedAt, layout })),
    customSets: listCustomSets(),
    settings,
    modeHouses: storage ? storedModeHouses(storage) : [],
    mainMode: getShownMode() ?? readModeStamp(storage) ?? readAppMode()?.mode ?? 'home',
    ...(career !== null ? { career } : {}),
    ...(myFurniture.length > 0 ? { myFurniture } : {}),
    ...(shoppingLists !== null ? { shoppingLists } : {}),
    ...designOptionsPart(current, storage),
  };
}

/** The design options part (#1113): left out when there are none, so older files read the same. */
function designOptionsPart(current: RoomLayout | null, storage: Storage | null): { designOptions?: unknown[] } {
  const sets = storage ? readOptionSetsForBackup(current, storage) : [];
  return sets.length > 0 ? { designOptions: sets } : {};
}

// --- #936 plan image store ---
/**
 * The backup as a file that stands alone (#936): every floor-plan image a
 * stored house names by ref is put back in it. A ref that can't be read
 * stays, as stored.
 */
export async function inlineBackupPlanImages(bundle: BackupBundle): Promise<BackupBundle> {
  return withBackupUserImages(backupNamesPlanImages(bundle) ? await inlinePlanImages(bundle) : bundle);
}

/**
 * The player's own photos and finishes (#1111) that any house in the backup
 * names, carried once each in `planImages`: they live in the same image store
 * under the same ref, so a restore (`storeBackupPlanImages`) puts them back
 * unchanged, with no cap on their number. One that can't be read (or is past
 * a restore's cap) stays out, and `backupNamesPlanImages` then says the
 * backup doesn't count, as for a floor plan.
 */
async function withBackupUserImages(bundle: BackupBundle): Promise<BackupBundle> {
  const carried = bundle.planImages ?? {};
  const refs = userImageRefsInJson(JSON.stringify({ ...bundle, planImages: undefined })).filter((ref) => carried[ref] === undefined);
  if (refs.length === 0) return bundle;
  const images = await import('./user-image-store').then(({ userImagesFor }) => userImagesFor(refs).then((found) => found.images)).catch((): Record<string, string> => ({}));
  const kept = Object.fromEntries(Object.entries(images).filter(([, image]) => image.length <= MAX_STORAGE_ENTRY_CHARS));
  return Object.keys(kept).length === 0 ? bundle : { ...bundle, planImages: { ...carried, ...kept } };
}

async function inlinePlanImages(bundle: BackupBundle): Promise<BackupBundle> {
  const { inlinePlanImageRefs, inlineRawPlanImages, loadPlanImage } = await import('./plan-image-store');
  const [main, library, received, recoveryCopies, modeHouses, designOptions, planImages] = await Promise.all([
    inlinePlanImageRefs(bundle.main),
    inlinePlanImageRefs(bundle.library) as Promise<BackupLibraryEntry[]>,
    inlinePlanImageRefs(bundle.received) as Promise<BackupReceivedEntry[]>,
    Promise.all(bundle.recoveryCopies.map(async (copy) => ({ ...copy, raw: await inlineRawPlanImages(copy.raw) }))),
    inlinePlanImageRefs(bundle.modeHouses ?? []) as Promise<{ mode: AppMode; layout: unknown }[]>,
    // Design options (#1113) carry their images inline, like library copies.
    inlinePlanImageRefs(bundle.designOptions ?? []) as Promise<unknown[]>,
    // Restore points and kept versions keep naming theirs by ref; the file
    // carries each image once beside them.
    (async () => {
      const images: Record<string, string> = { ...bundle.planImages };
      for (const ref of snapshotPlanRefs(bundle)) {
        if (images[ref] !== undefined) continue;
        const image = await within(loadPlanImage(ref), PLAN_IMAGE_WAIT_MS, () => null);
        // One a restore would refuse as too large stays out: the backup then counts as partial.
        if (image !== null && image.length <= MAX_STORAGE_ENTRY_CHARS) images[ref] = image;
      }
      return images;
    })(),
  ]);
  return {
    ...bundle,
    main,
    library,
    received,
    recoveryCopies,
    modeHouses,
    ...(bundle.designOptions !== undefined ? { designOptions } : {}),
    ...(Object.keys(planImages).length > 0 ? { planImages } : {}),
  };
}

/** Every image ref the restore points' and kept versions' headers name (#936): the ground floor's and each storey's. */
export function snapshotPlanRefs(bundle: Pick<BackupBundle, 'restorePoints' | 'keptVersions'>): string[] {
  const refs = new Set<string>();
  for (const entry of [...bundle.restorePoints, ...bundle.keptVersions]) {
    if (!isRecord(entry)) continue;
    if (isPlanImageRef(entry.floorPlanRef)) refs.add(entry.floorPlanRef);
    if (isRecord(entry.storeyPlans)) {
      for (const note of Object.values(entry.storeyPlans)) if (isRecord(note) && isPlanImageRef(note.ref)) refs.add(note.ref);
    }
  }
  return [...refs];
}

/** Said when a backup went out with a floor-plan image it couldn't read (#936), in the language shown. */
export function planImagesNotInBackupText(): string {
  return t('storage.planImagesNotInBackup');
}

/** The English sentence of `planImagesNotInBackupText`, for callers not yet moved to it. */
export const PLAN_IMAGES_NOT_IN_BACKUP =
  'The backup was downloaded, but a floor-plan image couldn’t be read from this browser’s storage, so the file names it without holding it. Reload and back up again; until then this backup isn’t counted.';

/** Whether a backup holds a floor-plan image only by ref (`inlineBackupPlanImages` then has work). */
export function backupNamesPlanImages(bundle: BackupBundle): boolean {
  // A restore point or kept version naming an image the file doesn't carry (#936).
  // A restore leaves out an image past its cap: that one counts as missing too.
  const carried = (ref: string): boolean => (bundle.planImages?.[ref]?.length ?? Infinity) <= MAX_STORAGE_ENTRY_CHARS;
  if (snapshotPlanRefs(bundle).some((ref) => !carried(ref))) return true;
  const text = JSON.stringify({ ...bundle, planImages: undefined });
  // A photo or image finish (#1111) any house names that the file doesn't carry.
  if (userImageRefsInJson(text).some((ref) => !carried(ref))) return true;
  // No quotes: a recovered copy's raw text holds them escaped.
  return text.includes('floorPlanImageRef');
}

/**
 * Put a backup's floor-plan images in the image store before its houses are
 * saved (#936): the library copies then name them by ref, and a house the
 * library already holds is known as the same one.
 */
export async function storeBackupPlanImages(backup: ParsedBackup): Promise<void> {
  const images = new Set<string>();
  // Design options' houses too (#1113).
  const optionHouses = (backup.designOptions ?? []).flatMap((set) => set.options.map((option) => parseStoredLayout(option.layout)));
  for (const house of [backup.house, ...backup.library.map((entry) => entry.layout), ...optionHouses]) {
    // Every storey's (#936).
    if (house) for (const image of heldPlanImages(house)) images.add(image);
  }
  // And those its restore points and kept versions name (#936).
  for (const image of Object.values(backup.planImages)) images.add(image);
  // Bounded: a store that never opens can't hold up the restore.
  await Promise.all([...images].map((image) => storePlanImage(image, PLAN_IMAGE_WAIT_MS)));
}
// --- end #936 ---

/**
 * Saved layouts a backup can't carry because they don't open — listed ones
 * whose stored house fails the schema, and index entries the library can't
 * list. They stay in this browser; the backup notice says how many.
 */
export function libraryHousesLeftOut(): number {
  const storage = localStorageOrNull();
  const broken = listSavedLayouts().filter(
    (entry) => parseStoredLayout(parseJson(readKey(storage, `${LIBRARY_KEY_PREFIX}${entry.id}`))) === null
  ).length;
  return broken + countUnreadableSavedLayouts();
}

/** The file name a backup downloads as. */
export function backupFileName(now: number = Date.now()): string {
  return `house-builder-backup-${new Date(now).toISOString().slice(0, 10)}.json`;
}

export type BackupParseFailure = 'not-json' | 'not-backup' | 'newer-version';

export type BackupParseResult = { ok: true; bundle: ParsedBackup } | { ok: false; reason: BackupParseFailure };

/** Why a file isn't a backup this version can restore, in words. */
export const BACKUP_FAILURE_TEXT: Readonly<Record<BackupParseFailure, string>> = {
  get 'not-json'() {
    return t('storage.backupNotJson');
  },
  get 'not-backup'() {
    return t('storage.backupNotOurs');
  },
  get 'newer-version'() {
    return t('storage.backupNewerVersion');
  },
};

/** Read a backup file's text and validate all of it. */
export function parseBackup(text: string): BackupParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isRecord(json) || json.format !== BACKUP_FORMAT) return { ok: false, reason: 'not-backup' };
  const version = finite(json.version);
  if (version === null || version < 1) return { ok: false, reason: 'not-backup' };
  if (version > BACKUP_VERSION) return { ok: false, reason: 'newer-version' };

  // An entry that fails validation, or a part present but of the wrong
  // shape, is left out and counted; a part the file lacks is just empty.
  let invalid = 0;
  const part = (name: BackupPart): unknown[] => {
    const value = json[name];
    if (Array.isArray(value)) return value;
    if (value !== undefined && value !== null) invalid += 1;
    return [];
  };

  const library: ParsedBackup['library'] = [];
  for (const entry of part('library')) {
    const parsed = isRecord(entry) ? parseStoredLayout(entry.layout) : null;
    if (!parsed || !isRecord(entry) || typeof entry.name !== 'string') {
      invalid += 1;
      continue;
    }
    // Validated, and written back as it was stored, like any library blob:
    // loading it runs the schema's repairs again.
    library.push({ name: entry.name, savedAt: finite(entry.savedAt) ?? 0, stored: entry.layout as RoomLayout, layout: parsed });
  }

  const restorePoints: unknown[] = [];
  for (const entry of part('restorePoints')) {
    if (isRecord(entry) && finite(entry.savedAt) !== null && parseStoredLayout(entry.layout)) restorePoints.push(entry);
    else invalid += 1;
  }

  const keptVersions: unknown[] = [];
  for (const entry of part('keptVersions')) {
    if (isRecord(entry) && finite(entry.savedAt) !== null && parseStoredLayout(entry.layout)) keptVersions.push(entry);
    else invalid += 1;
  }

  const recoveryCopies: BackupRecoveryCopy[] = [];
  for (const entry of part('recoveryCopies')) {
    if (isRecord(entry) && typeof entry.raw === 'string' && entry.raw.length <= MAX_STORAGE_ENTRY_CHARS) {
      recoveryCopies.push({ savedAt: finite(entry.savedAt), raw: entry.raw });
    } else {
      invalid += 1;
    }
  }

  const received: ParsedBackup['received'] = [];
  for (const entry of part('received')) {
    const layout = isRecord(entry) ? parseStoredLayout(entry.layout) : null;
    if (layout && isRecord(entry)) {
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name : layout.name;
      received.push({ name, receivedAt: finite(entry.receivedAt) ?? 0, layout });
    } else {
      invalid += 1;
    }
  }

  const customSets: CustomFurnitureSet[] = [];
  for (const entry of part('customSets')) {
    const set = parseCustomSet(entry);
    if (set) customSets.push(set);
    else invalid += 1;
  }

  const myFurniture: MyPiece[] = [];
  const myFurnitureKept: unknown[] = [];
  for (const entry of part('myFurniture')) {
    const piece = parseMyPiece(entry);
    if (piece) myFurniture.push(piece);
    // A newer version's piece: kept as it is, like the stored ones (#340).
    else if (isKeptPieceEntry(entry)) myFurnitureKept.push(entry);
    else invalid += 1;
  }

  const settings: Record<string, string> = {};
  if (isRecord(json.settings)) {
    for (const [key, value] of Object.entries(json.settings)) {
      if (BACKUP_SETTINGS_KEYS.includes(key) && typeof value === 'string' && value.length <= MAX_SETTING_CHARS) {
        settings[key] = value;
      } else {
        invalid += 1;
      }
    }
  } else if (json.settings !== undefined && json.settings !== null) {
    invalid += 1;
  }

  // The career (#1025): one record, validated whole.
  const career = json.career === undefined || json.career === null ? null : parseCareer(json.career);
  if (json.career !== undefined && json.career !== null && !career) invalid += 1;

  // The shopping list (#1127): read like the stored key, mark by mark; a part with nothing readable is counted.
  const shoppingLists = json.shoppingLists === undefined || json.shoppingLists === null ? null : parseBackupShoppingLists(json.shoppingLists);
  if (json.shoppingLists !== undefined && json.shoppingLists !== null && !shoppingLists) invalid += 1;
  // Design options (#1113): each set validated whole, options that don't load left out.
  const options = parseBackupOptionSets(Array.isArray(json.designOptions) ? json.designOptions : []);
  invalid += options.invalid + (json.designOptions !== undefined && json.designOptions !== null && !Array.isArray(json.designOptions) ? 1 : 0);

  const house = parseStoredLayout(json.main ?? null);
  if (json.main !== null && json.main !== undefined && !house) invalid += 1;

  // Images by ref (#936): a ref and an image data URL each, or it is left out.
  const planImages: Record<string, string> = {};
  if (isRecord(json.planImages)) {
    for (const [ref, image] of Object.entries(json.planImages)) {
      if (isPlanImageRef(ref) && typeof image === 'string' && image.startsWith('data:image/') && image.length <= MAX_STORAGE_ENTRY_CHARS) planImages[ref] = image;
      else invalid += 1;
    }
  } else if (json.planImages !== undefined && json.planImages !== null) {
    invalid += 1;
  }

  const modeHouses: ParsedBackup['modeHouses'] = [];
  for (const entry of part('modeHouses')) {
    const layout = isRecord(entry) ? parseStoredLayout(entry.layout) : null;
    const mode = isRecord(entry) ? entry.mode : null;
    if (layout && isRecord(entry) && (mode === 'home' || mode === 'game') && !modeHouses.some((kept) => kept.mode === mode)) {
      modeHouses.push({ mode, stored: entry.layout as RoomLayout, layout });
    } else {
      invalid += 1;
    }
  }

  // The main house's mode: as the file says, else the mode it was saved in.
  const mainMode: AppMode | null =
    json.mainMode === 'home' || json.mainMode === 'game' ? json.mainMode : (parseStoredAppMode(settings[APP_MODE_KEY] ?? null)?.mode ?? null);

  return {
    ok: true,
    bundle: {
      exportedAt: finite(json.exportedAt) ?? 0,
      house,
      library,
      restorePoints,
      keptVersions,
      recoveryCopies,
      received,
      customSets,
      settings,
      planImages,
      modeHouses,
      mainMode,
      ...(career ? { career } : {}),
      ...(myFurniture.length > 0 ? { myFurniture } : {}),
      ...(myFurnitureKept.length > 0 ? { myFurnitureKept } : {}),
      ...(shoppingLists ? { shoppingLists } : {}),
      ...(options.sets.length > 0 ? { designOptions: options.sets } : {}),
      invalid,
    },
  };
}

/** What a backup holds — only what passed validation — for the question before a restore. */
export interface BackupSummary {
  hasHouse: boolean;
  library: number;
  restorePoints: number;
  keptVersions: number;
  received: number;
  customSets: number;
  /** Finished houses in the file's career (#1025); absent when it holds no career. */
  career?: number;
  /** Pieces of My furniture (#1110); absent when the file holds none. */
  myFurniture?: number;
  /** Design options (#1113); absent when the file holds none. */
  designOptions?: number;
  /** Entries or parts left out because they couldn't be read. */
  invalid: number;
}

export function summarizeBackup(backup: ParsedBackup): BackupSummary {
  return {
    hasHouse: backup.house !== null,
    // The other mode's houses come back as saved layouts or as that mode's house (#1036).
    library: backup.library.length + backup.modeHouses.length,
    restorePoints: backup.restorePoints.length,
    keptVersions: backup.keptVersions.length,
    received: backup.received.length,
    customSets: backup.customSets.length,
    ...(backup.career ? { career: backup.career.history.length } : {}),
    ...(backup.myFurniture ? { myFurniture: backup.myFurniture.length } : {}),
    ...(backup.designOptions ? { designOptions: optionCount(backup.designOptions) } : {}),
    invalid: backup.invalid,
  };
}

function optionCount(sets: readonly OptionSet[]): number {
  return sets.reduce((sum, set) => sum + set.options.length, 0);
}

/** What a restore did, part by part. */
export interface RestoreReport {
  library: number;
  restorePoints: number;
  keptVersions: number;
  recoveryCopies: number;
  received: number;
  customSets: number;
  settings: number;
  /** The other mode's houses put back as that mode's house (#1036); absent in reports made before. */
  modeHouses?: number;
  /** Finished houses the career gained (#1025); absent when the file held no career. */
  career?: number;
  /** Pieces of My furniture added (#1110); absent when the file held none. */
  myFurniture?: number;
  /** Shopping-list ticks and notes added (#1127); absent when the file held none. */
  shoppingMarks?: number;
  /** Design options added (#1113); absent when the file held none. */
  designOptions?: number;
  /**
   * A mode's house from the file saved as a library house instead of that
   * mode's slot (#1036): the shown mode's house, or one whose slot was taken.
   * The notice names where it went. Absent in reports made before.
   */
  filedModeHouses?: { mode: AppMode; name: string }[];
  /** Entries or parts of the file that failed validation and were left out. */
  invalid: number;
  /** Left out for lack of room under a cap, beside what this browser keeps. */
  skipped: {
    restorePoints: number;
    keptVersions: number;
    recoveryCopies: number;
    customSets: number;
    /** Names of the received houses the paste-board had no room for. */
    received: string[];
    /** Pieces of My furniture past its cap (#1110); absent when none. */
    myFurniture?: number;
    /** Design options left out (#1113): their letter holds another house here, or a tour was showing. */
    designOptions?: { letterTaken: number; inTour: number };
  };
  /** What the browser refused to store (full or blocked storage), in words: `saved layout “A”`. */
  failed: string[];
  /**
   * This browser's restore points dropped to make room for what was added:
   * they are the lowest-priority tenant of storage, so a write that needs
   * room evicts them, oldest first (#295). Said in the notice.
   */
  restorePointsDropped: number;
}

/** Recovery copies share at most this much room: they never crowd out the library or autosave. */
const MAX_RECOVERY_RESTORE_CHARS = 1024 * 1024;

/** A library name not in use yet: `name (backup)`, then `(backup 2)`… */
function freeLibraryName(name: string): string {
  for (let n = 1; ; n += 1) {
    const candidate = `${name} (backup${n === 1 ? '' : ` ${n}`})`;
    if (!layoutSlugExists(candidate)) return candidate;
  }
}

/** Content equality after both sides went through the schema, as stored houses do. */
function sameHouseContent(parsed: RoomLayout, layout: RoomLayout): boolean {
  return sameLayoutContent(parsed, parseStoredLayout(JSON.parse(JSON.stringify(layout))) ?? layout);
}

/**
 * Whether the library already holds this very house under any name. The name
 * is left out of the comparison: a copy saved as "A (backup)" carries that
 * name, and restoring the same file again must not add it a second time.
 */
function libraryHolds(layout: RoomLayout): boolean {
  const unnamed = { ...layout, name: '' };
  return listSavedLayouts().some((entry) => {
    const stored = loadNamedLayout(entry.id);
    // An image inline on one side and named by ref on the other is one (#936).
    return stored !== null && sameLayoutContent(comparablePlanImage({ ...stored, name: '' }), comparablePlanImage(unnamed));
  });
}

/**
 * Add a validated backup to what this browser holds. A restore adds what is
 * missing and never replaces or deletes anything: a library house whose name
 * is taken by a different house is saved as "name (backup)", the backup's
 * open house goes to the library (unless it is the open house, already in
 * the library, or untouched), received houses, sets and restore points fill
 * only the room their caps leave beside this browser's own, and a setting is
 * written only where none is stored. Recovery copies come last, into what
 * room is left, so they can't take the room anything else needs. `current`
 * is the open house.
 */
export function restoreBackup(backup: ParsedBackup, current: RoomLayout): RestoreReport {
  const report: RestoreReport = {
    library: 0,
    restorePoints: 0,
    keptVersions: 0,
    recoveryCopies: 0,
    received: 0,
    customSets: 0,
    settings: 0,
    modeHouses: 0,
    filedModeHouses: [],
    invalid: backup.invalid,
    skipped: { restorePoints: 0, keptVersions: 0, recoveryCopies: 0, customSets: 0, received: [] },
    failed: [],
    restorePointsDropped: 0,
  };
  const localPoints = listSnapshots().map((summary) => summary.id);
  // Read before anything is written: the settings restore may store a mode.
  const sayFiled = modesMatter(backup);

  // The main house of the other mode goes into that mode's slot, not the library.
  const parkMain = mainModeSlot(backup, current);
  restoreLibrary(backup, current, report, parkMain !== null);
  restoreModeHouses(backup, current, report);
  if (parkMain !== null) restoreMainModeHouse(backup, parkMain, report);

  const received = importReceivedLayouts(backup.received);
  if (received === null) report.failed.push(t('storage.failedReceivedHouses'));
  else {
    report.received = received.added;
    report.skipped.received = received.skipped;
  }

  const sets = importCustomSets(backup.customSets);
  if (sets === null) report.failed.push(t('storage.failedCustomSets'));
  else {
    report.customSets = sets.added;
    report.skipped.customSets = sets.skipped;
  }

  restoreSettings(backup.settings, report);
  restoreCareer(backup.career, current, report);
  restoreMyFurniture([...(backup.myFurniture ?? []), ...(backup.myFurnitureKept ?? [])], report);
  if (backup.shoppingLists) {
    // Add-only, within the list's own caps: a mark this browser has stays.
    const marks = restoreShoppingLists(backup.shoppingLists);
    if (marks === null) report.failed.push(t('takeoff.failedShoppingList'));
    else report.shoppingMarks = marks.added;
  }

  // Kept versions before restore points, so a point the file keeps is
  // restored as kept, not into the ring; within the kept caps and the
  // library's autosave rule, like a library save.
  const kept = importKeptVersions(backup.keptVersions, {
    roomCheck: (chars) => keepRoomShortfall(current, chars),
  });
  report.keptVersions = kept.added;
  report.skipped.keptVersions = kept.skipped;

  // Design options (#1113): add-only, under the library's autosave rule.
  if (backup.designOptions && backup.designOptions.length > 0) {
    const options = importOptionSets(backup.designOptions, current);
    report.designOptions = options.added;
    if (options.letterTaken > 0 || options.inTour > 0) report.skipped.designOptions = { letterTaken: options.letterTaken, inTour: options.inTour };
    // Only what storage refused didn't fit.
    if (options.noRoom > 0) report.failed.push(t('options.countOptions', { count: options.noRoom }));
  }

  const points = importSnapshots(backup.restorePoints);
  report.restorePoints = points.added;
  report.skipped.restorePoints = points.skipped;

  restoreRecoveryCopies(backup.recoveryCopies, report);
  const remaining = new Set(listSnapshots().map((summary) => summary.id));
  report.restorePointsDropped = localPoints.filter((id) => !remaining.has(id)).length;
  // A plain backup in a plain browser reads as it always did: no mode talk.
  if (!sayFiled) report.filedModeHouses = [];
  return report;
}

/** My furniture (#1110): add-only, like the custom sets; pieces past the cap are left out and said. */
function restoreMyFurniture(pieces: readonly unknown[], report: RestoreReport): void {
  if (pieces.length === 0) return;
  const imported = importMyFurniture(pieces);
  if (imported === null) report.failed.push(t('furniture.failedPieces'));
  else {
    report.myFurniture = imported.added;
    if (imported.skipped > 0) report.skipped.myFurniture = imported.skipped;
  }
}

/**
 * Whether modes matter to this restore (#1036): the file carries the other
 * mode's houses or a career, or this browser has chosen a mode or stamped
 * its save with one. Only then does the notice name a mode's house.
 */
function modesMatter(backup: ParsedBackup): boolean {
  if (backup.modeHouses.length > 0 || backup.career !== undefined) return true;
  const storage = localStorageOrNull();
  if (!storage) return false;
  try {
    return storage.getItem(APP_MODE_KEY) !== null || storage.getItem(MAIN_MODE_KEY) !== null;
  } catch {
    return false;
  }
}

function restoreLibrary(backup: ParsedBackup, current: RoomLayout, report: RestoreReport, skipMain: boolean): void {
  // One re-measure for the whole restore, not one per house (#711).
  batchLibraryChanges(() => restoreLibraryHouses(backup, current, report, skipMain));
}

function restoreLibraryHouses(backup: ParsedBackup, current: RoomLayout, report: RestoreReport, skipMain: boolean): void {
  const save = (stored: RoomLayout, name: string, savedAt?: number): boolean => {
    const outcome = saveNamedLayout(stored, name, savedAt === undefined ? {} : { savedAt });
    if (outcome.ok) report.library += 1;
    else report.failed.push(t('storage.failedSavedLayout', { name }));
    return outcome.ok;
  };
  for (const entry of backup.library) {
    if (libraryHolds(entry.layout)) continue;
    const name = entry.name.trim() || entry.layout.name || 'Untitled';
    save(entry.stored, layoutSlugExists(name) ? freeLibraryName(name) : name, entry.savedAt);
  }
  const house = backup.house;
  if (!skipMain && house && !isUntouched(house) && !sameHouseContent(house, current) && !libraryHolds(house)) {
    const name = freeLibraryName(house.name || 'Untitled');
    if (save(house, name) && backup.mainMode !== null) noteFiled(report, backup.mainMode, name);
  }
}

/**
 * The mode whose empty slot the file's main house goes into (#1036), or
 * null: only when it belongs to the mode not on screen here, that slot is
 * free and the file parks nothing else there, and it isn't the house on
 * screen. A game house restored into a browser showing the home builder
 * comes back with a switch, as it would have in the browser it came from.
 */
function mainModeSlot(backup: ParsedBackup, current: RoomLayout): AppMode | null {
  const storage = localStorageOrNull();
  const { house, mainMode } = backup;
  if (!storage || !house || mainMode === null || isUntouched(house) || sameHouseContent(house, current)) return null;
  const shown = getShownMode() ?? readModeStamp(storage) ?? readAppMode()?.mode ?? 'home';
  if (mainMode === shown || hasParkedHouse(mainMode, storage) || backup.modeHouses.some((entry) => entry.mode === mainMode)) return null;
  return mainMode;
}

/** The file's main house into its mode's slot; failing that (no room), into the library as any house. */
function restoreMainModeHouse(backup: ParsedBackup, mode: AppMode, report: RestoreReport): void {
  const storage = localStorageOrNull();
  const house = backup.house;
  if (!storage || !house) return;
  try {
    setItemEvictingSnapshots(storage, parkedHouseKey(mode), JSON.stringify(house));
    report.modeHouses = (report.modeHouses ?? 0) + 1;
    return;
  } catch {
    // No room as that mode's house: the library rule decides.
  }
  if (libraryHolds(house)) return;
  batchLibraryChanges(() => {
    const name = freeLibraryName(house.name || 'Untitled');
    const outcome = saveNamedLayout(house, name, {});
    if (outcome.ok) {
      report.library += 1;
      noteFiled(report, mode, name);
    } else report.failed.push(t('storage.failedSavedLayout', { name }));
  });
}

/** A mode's house went to the library under `name`, not into its slot: the notice says where. */
function noteFiled(report: RestoreReport, mode: AppMode, name: string): void {
  (report.filedModeHouses ??= []).push({ mode, name });
}

/**
 * Recovery copies come back only up to `MAX_RECOVERY_COPIES` and
 * `MAX_RECOVERY_RESTORE_CHARS`, and only into free room: they never evict
 * restore points or anything else, and a refused one stops nothing.
 */
function restoreRecoveryCopies(copies: readonly BackupRecoveryCopy[], report: RestoreReport): void {
  const storage = localStorageOrNull();
  if (!storage) return;
  const stored = readRecoveryCopies();
  const held = new Set(stored.map((copy) => copy.raw));
  let count = stored.length;
  let chars = 0;
  // Newest first, as the copies are ranked when kept.
  const ordered = [...copies].sort((a, b) => (b.savedAt ?? -1) - (a.savedAt ?? -1));
  for (const copy of ordered) {
    if (held.has(copy.raw)) continue;
    if (count >= MAX_RECOVERY_COPIES || chars + copy.raw.length > MAX_RECOVERY_RESTORE_CHARS) {
      report.skipped.recoveryCopies += 1;
      continue;
    }
    const key = `${RECOVERY_STORAGE_KEY}-${copy.savedAt ?? 0}-${Math.random().toString(36).slice(2, 8) || '0'}`;
    try {
      storage.setItem(key, copy.raw);
      held.add(copy.raw);
      count += 1;
      chars += copy.raw.length;
      report.recoveryCopies += 1;
    } catch {
      report.failed.push(t('storage.failedRecoveryCopy'));
    }
  }
}

/**
 * The other mode's houses (#1036), add-only: into the mode's empty slot when
 * that mode isn't the one on screen; otherwise, unless this browser already
 * holds that house, into the library as "name (backup)". A parked house is
 * never written over.
 */
function restoreModeHouses(backup: ParsedBackup, current: RoomLayout, report: RestoreReport): void {
  const storage = localStorageOrNull();
  if (!storage) return;
  const shown = getShownMode() ?? readModeStamp(storage) ?? readAppMode()?.mode ?? 'home';
  for (const { mode, stored, layout } of backup.modeHouses) {
    const parked = readParkedHouse(mode, storage);
    if (sameHouseContent(layout, current) || (parked !== null && sameHouseContent(layout, parked)) || libraryHolds(layout)) continue;
    if (mode !== shown && !hasParkedHouse(mode, storage)) {
      try {
        setItemEvictingSnapshots(storage, parkedHouseKey(mode), JSON.stringify(stored));
        report.modeHouses = (report.modeHouses ?? 0) + 1;
        continue;
      } catch {
        // No room as that mode's house: the library rule below decides.
      }
    }
    if (isUntouched(layout)) continue;
    batchLibraryChanges(() => {
      const name = freeLibraryName(layout.name || 'Untitled');
      const outcome = saveNamedLayout(stored, name, {});
      if (outcome.ok) {
        report.library += 1;
        noteFiled(report, mode, name);
      } else report.failed.push(t('storage.failedSavedLayout', { name }));
    });
  }
}

/**
 * The career (#1025), add-only like the rest (`mergeCareer`): a browser
 * without one takes the file's, otherwise the finished houses it lacks are
 * added with their pay and reputation. Stored like any career write:
 * restore points give way, the open house's save never does.
 */
function restoreCareer(career: CareerState | undefined, current: RoomLayout, report: RestoreReport): void {
  if (!career) return;
  // A career that can't be merged is skipped: the rest of the restore goes on.
  try {
    const local = loadCareer();
    const merged = mergeCareer(local, career);
    if (merged.state === local) {
      report.career = 0;
      return;
    }
    if (saveCareer(merged.state, { house: current })) report.career = merged.added;
    else report.failed.push(t('careerProgress.failedCareer'));
  } catch {
    report.failed.push(t('careerProgress.failedCareer'));
  }
}

/** The gardens a file carries, as this build reads them; null when none survive. */
function gardensRestored(value: string): string | null {
  const gardens = parseGardens(value);
  return gardens.size > 0 ? serialiseGardens(gardens) : null;
}

/** A setting is written only where this browser has none. */
function restoreSettings(settings: Record<string, string>, report: RestoreReport): void {
  const storage = localStorageOrNull();
  if (!storage) return;
  for (const [key, value] of Object.entries(settings)) {
    if (!BACKUP_SETTINGS_KEYS.includes(key)) continue;
    try {
      if (storage.getItem(key) !== null) continue;
      // A mode chosen for the first time here: the house on screen keeps its
      // mode, so the save is stamped with it before the mode changes (#1036).
      if (key === APP_MODE_KEY && storage.getItem(MAIN_MODE_KEY) === null && storage.getItem(STORAGE_KEY) !== null) {
        storage.setItem(MAIN_MODE_KEY, getShownMode() ?? readAppMode()?.mode ?? 'home');
      }
      // A garden is written only as read back: nothing malformed, no stray keys.
      const kept = key === GARDEN_STORAGE_KEY ? gardensRestored(value) : value;
      if (kept === null) continue;
      storage.setItem(key, kept);
      if (key === COZY_FINISHED_KEY) resetCozyFinishedCache();
      report.settings += 1;
    } catch {
      report.failed.push(t('storage.failedSetting'));
    }
  }
}

function quoted(names: readonly string[]): string {
  return listPlain(names.map((name) => t('storage.quotedName', { name: houseLabel(name) })));
}

/** What a restore did, in words, for the notice after it. Says only what happened. */
export function describeRestore(report: RestoreReport): string {
  const added: string[] = [];
  if (report.library > 0) added.push(t('storage.countSavedLayouts', { count: report.library }));
  if (report.restorePoints > 0) added.push(t('storage.countRestorePoints', { count: report.restorePoints }));
  if (report.keptVersions > 0) added.push(t('storage.countKeptVersions', { count: report.keptVersions }));
  if (report.recoveryCopies > 0) added.push(t('storage.countRecoveryCopies', { count: report.recoveryCopies }));
  if (report.received > 0) added.push(t('storage.countReceivedHouses', { count: report.received }));
  if (report.customSets > 0) added.push(t('storage.countCustomSets', { count: report.customSets }));
  if (report.settings > 0) added.push(t('storage.countSettings', { count: report.settings }));
  if ((report.modeHouses ?? 0) > 0) added.push(t('careerMode.countModeHouses', { count: report.modeHouses ?? 0 }));
  if (report.career !== undefined && report.career > 0) added.push(t('careerProgress.restoredCareer', { count: report.career }));
  if ((report.myFurniture ?? 0) > 0) added.push(t('furniture.countPieces', { count: report.myFurniture ?? 0 }));
  if ((report.designOptions ?? 0) > 0) added.push(t('options.countOptions', { count: report.designOptions ?? 0 }));

  const { skipped } = report;
  const left: string[] = [];
  if (skipped.received.length > 0) {
    left.push(t('storage.skippedReceived', { count: skipped.received.length, names: quoted(skipped.received) }));
  }
  if (skipped.customSets > 0) left.push(t('storage.skippedCustomSets', { count: skipped.customSets }));
  if ((skipped.myFurniture ?? 0) > 0) left.push(t('furniture.skippedPieces', { count: skipped.myFurniture ?? 0 }));
  if (skipped.restorePoints > 0) left.push(t('storage.skippedRestorePoints', { count: skipped.restorePoints }));
  if (skipped.keptVersions > 0) left.push(t('storage.skippedKeptVersions', { count: skipped.keptVersions }));
  if (skipped.recoveryCopies > 0) left.push(t('storage.skippedRecoveryCopies', { count: skipped.recoveryCopies }));
  if ((skipped.designOptions?.letterTaken ?? 0) > 0) left.push(t('options.skippedLetterTaken', { count: skipped.designOptions?.letterTaken ?? 0 }));
  if ((skipped.designOptions?.inTour ?? 0) > 0) left.push(t('options.skippedInTour', { count: skipped.designOptions?.inTour ?? 0 }));
  const nothingMissed = left.length === 0 && report.failed.length === 0 && report.invalid === 0;

  const lines: string[] = [];
  if (added.length > 0) lines.push(t('storage.restoreAdded', { list: listPlain(added) }));
  else if (nothingMissed) lines.push(t('storage.restoreNothingNew'));
  else lines.push(t('storage.restoreNothingAdded'));
  // Where a mode's house went when it couldn't go into its slot (#1036).
  for (const { mode, name } of report.filedModeHouses ?? []) {
    lines.push(t(mode === 'home' ? 'careerMode.restoredHomeToLibrary' : 'careerMode.restoredGameToLibrary', { name }));
  }
  if (left.length > 0) lines.push(t('storage.restoreNotAdded', { list: listSemicolon(left) }));
  if (report.failed.length > 0) lines.push(t('storage.restoreDidntFit', { list: listPlain(report.failed) }));
  if (report.invalid > 0) lines.push(t('storage.restoreInvalid', { count: report.invalid }));
  if (report.restorePointsDropped > 0) lines.push(t('storage.restoreDropped', { count: report.restorePointsDropped }));
  else lines.push(t('storage.restoreNothingReplaced'));
  return sentences(lines);
}
