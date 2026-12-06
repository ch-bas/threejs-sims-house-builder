/**
 * The language preference (#1038): per browser, never in the house. A first
 * visit takes the browser's language (`navigator.languages`); a choice in
 * View options is remembered under its own key, read back validated.
 *
 * A share-link tour (lib/tour-session) writes nothing to the visitor's
 * storage: a choice made in it shows at once and is written when the tour
 * ends (a kept copy, or back to the visitor's own house).
 *
 * A failed dictionary load (offline before the chunk was cached) keeps the
 * language on screen and remembers nothing.
 */
import { asLang, getLanguage, markDocumentLanguage, pickLanguage, setLanguage, t, type Lang } from './i18n';
import { LANGUAGE_KEY, OPTIONAL_CHUNK_ATTRIBUTE } from './language-boot';
import { safeGetItem, safeSetItem } from './safe-storage';
import { isTourSession, subscribeTourPhase } from './tour-session';

export { LANGUAGE_KEY } from './language-boot';

/** The language chosen on this browser, or null (never chosen, or unreadable). */
export function storedLanguage(storage?: Storage): Lang | null {
  return asLang(safeGetItem(LANGUAGE_KEY, storage));
}

/** The browser's language tags, most preferred first. */
export function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages && navigator.languages.length > 0) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/** The language to open in: the one chosen here, else the browser's best. */
export function initialLanguage(languages: readonly string[] = browserLanguages(), storage?: Storage): Lang {
  return storedLanguage(storage) ?? pickLanguage(languages);
}

/**
 * `setLanguage`, with the dictionary chunk's <script> marked optional, so a
 * failed load (offline) never sets off the page's chunk recovery reload.
 * Webpack adds the script while `import()` runs, before the first await, so
 * the scripts that appear during the synchronous call are the dictionary's.
 */
function loadLanguage(lang: Lang): Promise<boolean> {
  if (typeof document === 'undefined') return setLanguage(lang);
  const before = new Set(document.getElementsByTagName('script'));
  const loading = setLanguage(lang);
  for (const script of document.getElementsByTagName('script')) {
    if (!before.has(script)) script.setAttribute(OPTIONAL_CHUNK_ATTRIBUTE, '');
  }
  return loading;
}

/** The page's own (English) tab title, kept the first time another language replaces it. */
let englishTitle: string | null = null;
/** The tab title the shown language wants, and the watch that keeps it (#1159). */
let shownTitle: string | null = null;
let titleWatch: MutationObserver | null = null;

/**
 * Shows `title` and keeps it; every title change goes through here (from
 * `markDocument`), or the watch puts the old one back. React writes the page's own <title> text back
 * when it commits the head (Next's metadata, at hydration), which can come
 * after the boot set the language's.
 */
function keepTitle(title: string): void {
  shownTitle = title;
  if (document.title !== title) document.title = title;
  if (titleWatch || typeof MutationObserver === 'undefined' || !document.head) return;
  titleWatch = new MutationObserver(() => {
    if (shownTitle !== null && document.title !== shownTitle) document.title = shownTitle;
  });
  titleWatch.observe(document.head, { subtree: true, childList: true, characterData: true });
}

/**
 * The shown language on the page itself, for screen readers and
 * hyphenation, and in the tab title (#1154): English keeps the page's own.
 */
function markDocument(): void {
  const lang = getLanguage();
  markDocumentLanguage(lang);
  if (typeof document === 'undefined') return;
  englishTitle ??= document.title;
  keepTitle(lang === 'en' ? englishTitle : t('common.documentTitle'));
}

/** Give up waiting for a slow dictionary after this; it still applies when it lands. */
const BOOT_WAIT_MS = 3000;

/**
 * Boot (app/page.tsx, beside the editor chunk): load the opening language,
 * resolving when it shows, or after `BOOT_WAIT_MS` so a stalled download
 * never holds the editor back. Never rejects.
 */
export function startLanguage(languages?: readonly string[], storage?: Storage): Promise<void> {
  const lang = initialLanguage(languages, storage);
  if (lang === 'en') {
    markDocument();
    return Promise.resolve();
  }
  const loaded = loadLanguage(lang).then(
    () => markDocument(),
    () => markDocument()
  );
  return Promise.race([loaded, new Promise<void>((resolve) => setTimeout(resolve, BOOT_WAIT_MS))]);
}

let pending: { lang: Lang; storage: Storage | undefined } | null = null;
let stopWatchingTour: (() => void) | null = null;

/** Write the choice made during a tour once the tour is over. */
function writeWhenTourEnds(lang: Lang, storage: Storage | undefined): void {
  pending = { lang, storage };
  if (stopWatchingTour) return;
  stopWatchingTour = subscribeTourPhase(() => {
    if (isTourSession() || !pending) return;
    safeSetItem(LANGUAGE_KEY, pending.lang, pending.storage);
    pending = null;
    stopWatchingTour?.();
    stopWatchingTour = null;
  });
}

/**
 * The picker's choice: shows the language and remembers it (after the tour,
 * in a tour). False when its dictionary couldn't load: the shown language
 * stays and nothing is stored.
 */
export async function chooseLanguage(lang: Lang, storage?: Storage): Promise<boolean> {
  if (!(await loadLanguage(lang))) {
    markDocument();
    return false;
  }
  markDocument();
  if (isTourSession()) writeWhenTourEnds(lang, storage);
  else safeSetItem(LANGUAGE_KEY, lang, storage);
  return true;
}

/** Tests only: forget a choice waiting for a tour to end, and the page's own title. */
export function resetLanguageChoiceForTests(): void {
  pending = null;
  stopWatchingTour?.();
  stopWatchingTour = null;
  englishTitle = null;
  shownTitle = null;
  titleWatch?.disconnect();
  titleWatch = null;
}
