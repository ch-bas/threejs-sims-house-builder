/** The electrical layer (#1112): its View switch, the plan legend, a switch's lights and Explore's prompt. */
export const electrical = {
  /** The View menu's switch for the plan's electrical layer. */
  viewLabel: 'Electrical plan',
  viewHint: 'Sockets, switches and light points on the plan, with a legend',
  /** The legend's heading on the plan, the blueprint and the exports. */
  legendTitle: 'Electrical',
  legendSocket: 'Socket outlet',
  legendDoubleSocket: 'Double socket outlet',
  legendSwitch: 'Light switch',
  legendLight: 'Light point',
  /** The dashed line from a switch to a light it controls. */
  legendLink: 'Switch to light',
  /** A light switch's popover: the lights it controls. */
  linksTitle: 'Controls these lights',
  linksNone: 'No lights on this floor yet.',
  linksHint: 'In Explore, this switch turns the ticked lights on and off.',
  /** A light in that list when several share a name: its name and its number on the storey. */
  lampNumbered: '{name} {number}',
  /** Explore's prompt at a linked switch. */
  switchOffLights: 'Switch off the lights',
  switchOnLights: 'Switch on the lights',
} as const;
