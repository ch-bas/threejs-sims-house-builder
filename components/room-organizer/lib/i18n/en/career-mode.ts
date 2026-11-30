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
  modeTourNote: 'The mode can be changed in your own house.',
  allTools: 'Show every tool',
  allToolsHint: 'Plan exports, dimensions, cameras, Wi-Fi and floor-plan tracing in the game too',
  /** After a switch: each mode keeps its own house. */
  switchedToGame: 'Game mode. Your home is kept for when you switch back.',
  switchedToHome: 'Home builder. Your game is kept for when you switch back.',
  switchNoRoom: 'There is no room in this browser to keep this house aside, so the mode stays as it is. Free some space under Manage → Storage.',
  switchWhileOpening: 'Your house is still opening. Try again in a moment.',
  otherHouseKeptAside: 'The other mode’s house could not be read, so it was kept as a recovered copy.',
} as const;
