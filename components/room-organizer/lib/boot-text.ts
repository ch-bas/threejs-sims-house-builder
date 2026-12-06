/**
 * The few words the page shows before the app's dictionaries load (#1159):
 * the loading line here, the 404 page's in lib/not-found-text. Each table is
 * keyed by the `<html lang>` tag the <head> language script (lib/language-boot)
 * sets before the body is parsed, and leaves English out: the markup says it.
 *
 * `bootTextScript` is an inline script placed right after a box: during
 * parsing, before the first paint, it swaps the text of the box's
 * `[data-boot="i"]` elements for entry i in the page's language and gives
 * the box that `lang`, so capitals follow the text's own rules (#1147); with
 * a title entry it also sets the tab title, and keeps it.
 * Inline scripts are allowed by hash under the CSP (scripts/add-csp.mjs).
 *
 * The loading line repeats the dictionaries' `walk.loadingTitle` (a test
 * keeps them equal); this module stays tiny, as app/page.tsx ships it.
 */

/** Texts per `<html lang>` tag, by `data-boot` index. */
export type BootTable = Readonly<Record<string, readonly string[]>>;

/** The loading line, for app/page.tsx. */
export const BOOT_LINE: BootTable = {
  de: ['Grundstück wird geladen…'],
  tr: ['Arsa yükleniyor…'],
  fr: ['Chargement du terrain…'],
  'zh-Hans': ['正在加载地块…'],
  ja: ['敷地を読み込んでいます…'],
  id: ['Memuat lahan…'],
  es: ['Cargando el terreno…'],
  'pt-BR': ['Carregando o terreno…'],
  hi: ['प्लॉट लोड हो रहा है…'],
};

/** The <meta name> a page carries its table in, for `bootTextMetaScript`. */
export const BOOT_TEXT_META = 'pc-boot-text';

/**
 * The inline script for the box just before it; `titleAt` also sets the
 * tab title from that entry. English pages are left as they are.
 */
export function bootTextScript(table: BootTable, titleAt?: number): string {
  return boxScript(JSON.stringify(table), titleAt);
}

/**
 * The same, reading the table from the page's `BOOT_TEXT_META` tag: the
 * 404 page's script also rides in every page's RSC payload (Next renders
 * the root not-found tree into each page), its metadata does not.
 */
export function bootTextMetaScript(titleAt?: number): string {
  return boxScript(`JSON.parse(document.querySelector('meta[name="${BOOT_TEXT_META}"]').content)`, titleAt);
}

function boxScript(tableSource: string, titleAt?: number): string {
  // React writes the page's own <title> back when it hydrates the head: keep ours.
  const title =
    titleAt === undefined
      ? ''
      : `var t=x[${titleAt}];document.title=t;new MutationObserver(function(){if(document.title!==t)document.title=t}).observe(document.head,{subtree:true,childList:true,characterData:true});`;
  return `(function(){try{var l=document.documentElement.lang,T=${tableSource},x=Object.prototype.hasOwnProperty.call(T,l)?T[l]:null,s=document.currentScript,b=s&&s.previousElementSibling;if(!x||!b)return;b.lang=l;var e=b.querySelectorAll('[data-boot]');for(var i=0;i<e.length;i++)e[i].textContent=x[+e[i].getAttribute('data-boot')];${title}}catch(e){}})();`;
}

/** The loading line in the page's language, for the client render of the box. */
export function bootLine(): { lang: string; text: string } {
  const lang = typeof document === 'undefined' ? 'en' : document.documentElement.lang;
  const text = Object.hasOwn(BOOT_LINE, lang) ? BOOT_LINE[lang]?.[0] : undefined;
  return text === undefined ? { lang: 'en', text: 'Loading the lot…' } : { lang, text };
}
