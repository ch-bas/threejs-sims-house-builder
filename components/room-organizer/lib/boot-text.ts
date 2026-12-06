/**
 * The few words the page shows before the app's dictionaries load (#1159):
 * the loading line and the 404 page. Each table is keyed by the `<html lang>`
 * tag the <head> language script (lib/language-boot) sets before the body is
 * parsed, and leaves English out: the markup already says it.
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

/** The 404 page (app/not-found.tsx): heading, text, link, then the tab title. */
export const NOT_FOUND_TEXT: BootTable = {
  de: [
    'Hier ist nichts gebaut',
    'Diese Seite gibt es nicht. Geh zurück zum Hausplaner und bau weiter an deinem Haus.',
    'Zurück zum Hausplaner',
    'Seite nicht gefunden · Three.js Hausplaner',
  ],
  tr: [
    'Burada inşa edilmiş bir şey yok',
    'Bu sayfa mevcut değil. Evinizi yapmaya devam etmek için ev inşa aracına dönün.',
    'Ev inşa aracına dönün',
    'Sayfa bulunamadı · Three.js Ev İnşa Aracı',
  ],
  fr: [
    'Rien n’est construit ici',
    'Cette page n’existe pas. Revenez au constructeur pour continuer votre maison.',
    'Retour au constructeur',
    'Page introuvable · Constructeur de maison Three.js',
  ],
  'zh-Hans': ['这里什么也没建', '此页面不存在。返回房屋建造器，继续建造你的房子。', '返回建造器', '页面未找到 · Three.js 房屋建造器'],
  ja: [
    'ここには何も建っていません',
    'このページは存在しません。ハウスビルダーに戻って、家づくりを続けましょう。',
    'ビルダーに戻る',
    'ページが見つかりません · Three.js ハウスビルダー',
  ],
  id: [
    'Belum ada yang dibangun di sini',
    'Halaman ini tidak ada. Kembali ke pembuat rumah untuk melanjutkan rumah Anda.',
    'Kembali ke pembuat rumah',
    'Halaman tidak ditemukan · Pembuat Rumah Three.js',
  ],
  es: [
    'Aquí no hay nada construido',
    'Esta página no existe. Vuelve al constructor para seguir con tu casa.',
    'Volver al constructor',
    'Página no encontrada · Constructor de casas Three.js',
  ],
  'pt-BR': [
    'Nada construído aqui',
    'Esta página não existe. Volte ao construtor para continuar sua casa.',
    'Voltar ao construtor',
    'Página não encontrada · Construtor de casas Three.js',
  ],
  hi: [
    'यहाँ कुछ नहीं बना है',
    'यह पेज मौजूद नहीं है। अपना घर बनाना जारी रखने के लिए निर्माता पर वापस जाएँ।',
    'निर्माता पर वापस जाएँ',
    'पेज नहीं मिला · Three.js घर निर्माता',
  ],
};

/** The 404 table's tab title entry. */
export const NOT_FOUND_TITLE_AT = 3;

/**
 * The inline script for the box just before it; `titleAt` also sets the
 * tab title from that entry. English pages are left as they are.
 */
export function bootTextScript(table: BootTable, titleAt?: number): string {
  // React writes the page's own <title> back when it hydrates the head: keep ours.
  const title =
    titleAt === undefined
      ? ''
      : `var t=x[${titleAt}];document.title=t;new MutationObserver(function(){if(document.title!==t)document.title=t}).observe(document.head,{subtree:true,childList:true,characterData:true});`;
  return `(function(){try{var l=document.documentElement.lang,T=${JSON.stringify(table)},x=Object.prototype.hasOwnProperty.call(T,l)?T[l]:null,s=document.currentScript,b=s&&s.previousElementSibling;if(!x||!b)return;b.lang=l;var e=b.querySelectorAll('[data-boot]');for(var i=0;i<e.length;i++)e[i].textContent=x[+e[i].getAttribute('data-boot')];${title}}catch(e){}})();`;
}

/** The loading line in the page's language, for the client render of the box. */
export function bootLine(): { lang: string; text: string } {
  const lang = typeof document === 'undefined' ? 'en' : document.documentElement.lang;
  const text = Object.hasOwn(BOOT_LINE, lang) ? BOOT_LINE[lang]?.[0] : undefined;
  return text === undefined ? { lang: 'en', text: 'Loading the lot…' } : { lang, text };
}
