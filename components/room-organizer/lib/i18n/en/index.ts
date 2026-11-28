/**
 * Every English namespace (#1038). A new namespace adds one line here and
 * one in `de/index.ts` and `tr/index.ts`.
 */
import { aCatalogue } from './a-catalogue';
import { aGame } from './a-game';
import { aHeader } from './a-header';
import { aItem } from './a-item';
import { aTools } from './a-tools';
import { common } from './common';
import { format } from './format';
import { keys } from './keys';
import { settings } from './settings';

export const EN = {
  common,
  settings,
  format,
  keys,
  aGame,
  aTools,
  aCatalogue,
  aHeader,
  aItem,
} as const;
