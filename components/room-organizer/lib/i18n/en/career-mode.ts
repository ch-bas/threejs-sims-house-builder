import { type MessageParams, plural } from '../core';

/** Game or Home builder (#1036), the player set of tools (#1028) and the language entries. */
export const careerMode = {
  /** The start chooser's first question. */
  modeQuestion: 'How would you like to start?',
  playGame: 'Play the game',
  playGameBlurb: 'Clients, move-in day, earnings and unlocks',
  buildHome: 'Just build a home',
  buildHomeBlurb: 'The free builder, with every tool and item open',
  back: 'Back',
  /** The house menu in the top-left badge. */
  menuButton: 'House menu: language and mode',
  menuTitle: 'House menu',
  modeHeading: 'Mode',
  modeGame: 'Game',
  modeGameHint: 'Clients and move-in day; the planning tools step aside',
  modeHome: 'Home builder',
  modeHomeHint: 'The free builder with every tool',
  allTools: 'Show every tool',
  allToolsHint: 'Plan exports, dimensions, cameras, Wi-Fi and floor-plan tracing in the game too',
  /** After a switch: each mode keeps its own house. */
  switchedToGame: 'Game mode. Your home is kept for when you switch back.',
  switchedToHome: 'Home builder. Your game is kept for when you switch back.',
  switchNoRoom: 'There is no room in this browser to keep this house aside, so the mode stays as it is. Free some space under Manage → Storage.',
  switchWhileOpening: 'Your house is still opening. Try again in a moment.',
  otherHouseKeptAside: 'The other mode’s house could not be read, so it was kept as a recovered copy.',
  /** A tab whose house belongs to the other mode, after another tab switched. */
  staleNote: 'Another tab switched modes. Load that tab’s house (Changed in another tab → Load) or reload this page.',
  switchOtherTab: 'Another tab switched modes, so this house wasn’t switched. Load that tab’s house or reload this page first.',
  switchNewer: 'A newer version of the app saved this house, so the mode stays as it is.',
  /** The save indicator and Keep a copy when another tab switched modes. */
  otherModeLabel: 'Not saved: another tab switched modes',
  otherModeDetail: 'Another tab now shows the other mode’s house. Load it or reload this page; this house is kept until then.',
  copyNotSavedOtherMode: 'Nothing was saved: another tab switched modes. Reload this page and try again.',
  /** A backup restore: the other mode’s houses put back. */
  countModeHouses: (p: MessageParams) => plural(Number(p.count ?? 0), { one: 'the other mode’s house', other: 'the other mode’s house' }),
  /** A backup restore: a mode’s house saved as a library house, not into its slot. */
  restoredHomeToLibrary: 'Your home-builder house from the backup was added to Saved layouts as “{name}”.',
  restoredGameToLibrary: 'Your game house from the backup was added to Saved layouts as “{name}”.',
} as const;
