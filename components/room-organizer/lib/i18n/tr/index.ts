/** Turkish, loaded on demand (#1046). Same namespaces as `en/index.ts`. */
import { aCatalogue } from './a-catalogue';
import { aGame } from './a-game';
import { aHeader } from './a-header';
import { aItem } from './a-item';
import { aTools } from './a-tools';
import { common } from './common';
import { format } from './format';
import { keys } from './keys';
import { settings } from './settings';
import type { LanguageCatalogue } from '../index';

const TR: LanguageCatalogue = {
  common,
  settings,
  format,
  keys,
  aGame,
  aTools,
  aCatalogue,
  aHeader,
  aItem,
};

export default TR;
