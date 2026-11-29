import type { Translation } from '../core';
import type { wiring as en } from '../en/wiring';

export const wiring: Translation<typeof en> = {
  layPaving: '家の外をドラッグして舗装を敷きます',
  layGravel: '家の外をドラッグして砂利を敷きます',
  layDeck: '家の外をドラッグしてウッドデッキを敷きます',
  layLawn: '家の外をドラッグして芝生を敷きます',
  escToStop: 'Esc で終了',
  itemLocked: 'ロック中',
};
