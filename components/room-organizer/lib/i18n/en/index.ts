/**
 * Every English namespace (#1038). A new namespace adds one line here and
 * one in `de/index.ts` and `tr/index.ts`.
 */
import { common } from './common';
import { format } from './format';
import { keys } from './keys';
import { settings } from './settings';

export const EN = {
  common,
  settings,
  format,
  keys,
} as const;
