/**
 * "Show me" on the What's new card (#931): where a line's feature lives.
 * Data, never copy. The changelog says it: a bullet carries a
 * `<!-- show-me: <place> -->` marker naming one of `SHOW_ME_PLACES` (unseen
 * on GitHub); the build stamps it as the line's hint (`scripts/whats-new.mjs`)
 * and this module maps it to a place on screen. A new place is one entry
 * here and a `data-show-me` mark where it renders.
 *
 * `SHOW_ME_BY_ISSUE` is the fallback for bullets written before the markers:
 * the issue numbers they link. Keep it to the release the card shows.
 */
import { toolShown, type ModeTool } from './career/mode-tools';
import type { ViewOptionKey } from './view-options';

/** The drawer's tabs, as `panels/sidebar-tabs` names them. */
export type ShowMeTab = 'build' | 'buy' | 'style' | 'manage';

/** A section of the View options menu, marked `data-show-me` there. */
export type ShowMeViewSection = 'language' | 'quality' | 'help' | 'photo' | 'units' | ViewOptionKey;

export type ShowMePlace =
  /**
   * A drawer panel. `gameOnly`: shown in the game only. `tool`: the feature
   * is one of the game's left-out tools (`lib/career/mode-tools`), so no
   * link while it is left out.
   */
  | { kind: 'drawer'; tab: ShowMeTab; section: string; gameOnly?: true; tool?: ModeTool }
  /** The house menu: the badge's 🌐 popup, or the drawer's card where the badge folds it away. */
  | { kind: 'house' }
  | { kind: 'view'; section: ShowMeViewSection }
  | { kind: 'shortcuts' };

export const SHOW_ME_PLACES = {
  'house-menu': { kind: 'house' },
  floors: { kind: 'drawer', tab: 'build', section: 'floors' },
  room: { kind: 'drawer', tab: 'build', section: 'room' },
  'floor-plan': { kind: 'drawer', tab: 'build', section: 'room', tool: 'floorPlanTracing' },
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
  'plan-export': { kind: 'drawer', tab: 'manage', section: 'export', tool: 'exportSvg' },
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

/** Issue number → place, for the shown release's bullets that have no marker (2.1.0). */
export const SHOW_ME_BY_ISSUE: Readonly<Record<number, ShowMeId>> = {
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
  936: 'floor-plan',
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
  /** The game (the career panel shows, the professional tools may not). */
  gameMode: boolean;
  /** The game's "Show every tool" (#1028). */
  allTools: boolean;
  /** A phone's dock: no keyboard, so no shortcut sheet (Help hides its entry too). */
  compact: boolean;
  /** The 2D plan shows: Photo mode is off there. */
  plan2D: boolean;
}

/** Whether a link to `id` can land now. */
export function showMeAvailable(id: ShowMeId, context: ShowMeContext): boolean {
  if (context.touring || context.exploring) return false;
  const place: ShowMePlace = SHOW_ME_PLACES[id];
  switch (place.kind) {
    case 'shortcuts':
      return !context.compact;
    case 'view':
      return !(place.section === 'photo' && context.plan2D);
    case 'house':
      return true;
    case 'drawer':
      if (place.gameOnly && !context.gameMode) return false;
      return place.tool === undefined || toolShown(place.tool, context.gameMode ? 'game' : 'home', context.allTools);
    default:
      return false;
  }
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
