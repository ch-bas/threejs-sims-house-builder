/** German, loaded on demand (#1045). Same namespaces as `en/index.ts`. */
import { common } from './common';
import { format } from './format';
import { keys } from './keys';
import { settings } from './settings';
import type { LanguageCatalogue } from '../index';

const DE: LanguageCatalogue = {
  common,
  settings,
  format,
  keys,
};

export default DE;
