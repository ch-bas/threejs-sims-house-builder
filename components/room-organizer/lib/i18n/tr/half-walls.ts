import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Duvar yüksekliği',
  full: 'Tam',
  half: 'Yarım',
  top: 'Üst',
  itemTooTall: 'Bu duvardaki {item} bu yüksekliğe sığmaz. Önce onu taşıyın.',
  openingTooTall: '{item}, içinde bulunduğu yarım duvarın üstüne taşar.',
  decorAbove: 'Asılı olduğu yarım duvarın üstüne taşar.',
};
