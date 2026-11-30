/**
 * The language before the first paint (#1038), kept apart from
 * lib/language so the root layout's import stays light (#584): the storage
 * key, and the inline <head> script that sets `<html lang>` from the stored
 * choice or the browser's language, as `initialLanguage` decides it.
 */
import { LANG_TAGS, LANGS, LEGACY_LANG_CODES } from './i18n/core';

export const LANGUAGE_KEY = 'standalone-room-organizer-language';

/**
 * Marks the <script> of a dictionary chunk (lib/language): app/chunk-recovery
 * leaves a failed one to the language's own handling (the shown language
 * stays, a notice says why) instead of reloading the page.
 */
export const OPTIONAL_CHUNK_ATTRIBUTE = 'data-pc-optional-chunk';

/** For app/layout.tsx; allowed by hash under the CSP. */
export const LANGUAGE_BOOT_SCRIPT = `(function(){try{var L=${JSON.stringify(LANGS)},T=${JSON.stringify(LANG_TAGS)},O=${JSON.stringify(LEGACY_LANG_CODES)},v=null;
try{v=localStorage.getItem(${JSON.stringify(LANGUAGE_KEY)});}catch(e){}
if(L.indexOf(v)<0){v=null;var n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];
for(var i=0;i<n.length&&!v;i++){var c=String(n[i]).toLowerCase().split('-')[0];if(Object.prototype.hasOwnProperty.call(O,c))c=O[c];if(L.indexOf(c)>=0)v=c;}}
document.documentElement.lang=v?T[v]:'en';}catch(e){}})();`;
