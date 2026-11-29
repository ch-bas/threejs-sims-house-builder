import type { Translation } from '../core';
import type { wiring as en } from '../en/wiring';

export const wiring: Translation<typeof en> = {
  layPaving: 'Zieh außerhalb des Hauses, um Pflaster zu verlegen',
  layGravel: 'Zieh außerhalb des Hauses, um Kies zu streuen',
  layDeck: 'Zieh außerhalb des Hauses, um eine Holzterrasse zu bauen',
  layLawn: 'Zieh außerhalb des Hauses, um Rasen anzulegen',
  escToStop: 'Esc zum Beenden',
  itemLocked: 'Gesperrt',
};
