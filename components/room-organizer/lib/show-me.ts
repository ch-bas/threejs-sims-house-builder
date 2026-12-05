/**
 * "Show me" on the What's new card (#931): where a line's feature lives.
 * Data, never copy: the build stamps each line's hints (its changelog
 * bullet's issue numbers, and a `<!-- show-me: place -->` marker when the
 * bullet carries one, `scripts/whats-new.mjs`), and this module maps them
 * to a place on screen. A release adds no code here unless it opens a new
 * issue in an existing place, which is one line in `SHOW_ME_BY_ISSUE`.
 */
import type { ViewOptionKey } from './view-options';

/** The drawer's tabs, as `panels/sidebar-tabs` names them. */
export type ShowMeTab = 'build' | 'buy' | 'style' | 'manage';

/** A section of the View options menu, marked `data-show-me` there. */
export type ShowMeViewSection = 'language' | 'quality' | 'help' | 'photo' | 'units' | ViewOptionKey;

export type ShowMePlace =
  | { kind: 'drawer'; tab: ShowMeTab; section: string; gameOnly?: true }
  /** The house menu: the badge's 🌐 popup, or the drawer's card where the badge folds it away. */
  | { kind: 'house' }
  | { kind: 'view'; section: ShowMeViewSection }
  | { kind: 'shortcuts' };

export const SHOW_ME_PLACES = {
  'house-menu': { kind: 'house' },
  floors: { kind: 'drawer', tab: 'build', section: 'floors' },
  room: { kind: 'drawer', tab: 'build', section: 'room' },
  walls: { kind: 'drawer', tab: 'build', section: 'walls' },
  zones: { kind: 'drawer', tab: 'build', section: 'zones' },
  roof: { kind: 'drawer', tab: 'build', section: 'roof' },
  site: { kind: 'drawer', tab: 'build', section: 'site' },
  grounds: { kind: 'drawer', tab: 'build', section: 'grounds' },
  catalogue: { kind: 'drawer', tab: 'buy', section: 'catalogue' },
  themes: { kind: 'drawer', tab: 'style', section: 'themes' },
  time: { kind: 'drawer', tab: 'style', section: 'time' },
  cameras: { kind: 'drawer', tab: 'manage', section: 'cameras' },
  export: { kind: 'drawer', tab: 'manage', section: 'export' },
  career: { kind: 'drawer', tab: 'manage', section: 'career', gameOnly: true },
  templates: { kind: 'drawer', tab: 'manage', section: 'templates' },
  library: { kind: 'drawer', tab: 'manage', section: 'library' },
  storage: { kind: 'drawer', tab: 'manage', section: 'storage' },
  statistics: { kind: 'drawer', tab: 'manage', section: 'statistics' },
  achievements: { kind: 'drawer', tab: 'manage', section: 'achievements' },
  language: { kind: 'view', section: 'language' },
  quality: { kind: 'view', section: 'quality' },
  help: { kind: 'view', section: 'help' },
  photo: { kind: 'view', section: 'photo' },
  units: { kind: 'view', section: 'units' },
  measure: { kind: 'view', section: 'measurementMode' },
  shortcuts: { kind: 'shortcuts' },
} as const satisfies Record<string, ShowMePlace>;

export type ShowMeId = keyof typeof SHOW_ME_PLACES;

/** Issue number → place, for changelog bullets that link their issue. */
export const SHOW_ME_BY_ISSUE: Readonly<Record<number, ShowMeId>> = {
  // 2.1.0
  1036: 'house-menu',
  1022: 'career',
  1023: 'career',
  1024: 'career',
  1025: 'career',
  1026: 'career',
  1027: 'career',
  1029: 'career',
  1030: 'career',
  707: 'storage',
  785: 'roof',
  936: 'room',
  // 2.0.0
  1031: 'catalogue',
  1032: 'catalogue',
  1033: 'catalogue',
  1034: 'catalogue',
  1035: 'catalogue',
  1038: 'language',
  1039: 'language',
  1040: 'language',
  1041: 'language',
  1042: 'language',
  1045: 'language',
  1046: 'language',
  1047: 'language',
  1048: 'language',
  1049: 'language',
  1050: 'language',
  1043: 'shortcuts',
  // 1.39.0 and before
  931: 'help',
  932: 'shortcuts',
  928: 'storage',
  937: 'export',
  921: 'measure',
  924: 'grounds',
  925: 'zones',
  920: 'room',
  912: 'photo',
  909: 'achievements',
  725: 'units',
};

export function isShowMeId(value: string): value is ShowMeId {
  return Object.hasOwn(SHOW_ME_PLACES, value);
}

/**
 * The place a line's hints point to: a marker (a plain id) first, then its
 * issues (`#123`) in order; null when none has a place.
 */
export function showMeFor(hints: readonly string[] | undefined): ShowMeId | null {
  if (!hints) return null;
  for (const hint of hints) {
    if (!hint.startsWith('#') && isShowMeId(hint)) return hint;
  }
  for (const hint of hints) {
    const match = /^#(\d{1,6})$/.exec(hint);
    if (!match) continue;
    const issue = Number(match[1]);
    if (Object.hasOwn(SHOW_ME_BY_ISSUE, issue)) return SHOW_ME_BY_ISSUE[issue] ?? null;
  }
  return null;
}

export interface ShowMeContext {
  /** A share-link tour: nothing opens. */
  touring: boolean;
  /** EXPLORE or photo mode: the card waits them out, and so do its links. */
  exploring: boolean;
  /** The career panel shows only in the game. */
  gameMode: boolean;
  /** A phone's dock: no keyboard, so no shortcut sheet (Help hides its entry too). */
  compact: boolean;
}

/** Whether a link to `id` can land now. */
export function showMeAvailable(id: ShowMeId, context: ShowMeContext): boolean {
  if (context.touring || context.exploring) return false;
  const place: ShowMePlace = SHOW_ME_PLACES[id];
  if (place.kind === 'shortcuts') return !context.compact;
  return !(place.kind === 'drawer' && place.gameOnly && !context.gameMode);
}

/** The `data-show-me` value a place's element carries. */
export function showMeSelector(id: ShowMeId): string {
  const place: ShowMePlace = SHOW_ME_PLACES[id];
  if (place.kind === 'shortcuts') return '';
  if (place.kind === 'house') return '[data-show-me="house"]';
  return `[data-show-me="${place.kind}.${place.section}"]`;
}

/**
 * Whether the drawer should be open for `place`: yes for a drawer panel and
 * for the house menu where the badge folds it into the drawer; no for
 * anything else, which the drawer would cover.
 */
export function drawerWanted(place: ShowMePlace, houseMenuFolded: boolean): boolean {
  return place.kind === 'drawer' || (place.kind === 'house' && houseMenuFolded);
}
