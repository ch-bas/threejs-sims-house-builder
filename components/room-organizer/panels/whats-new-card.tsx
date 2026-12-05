'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useViewSettings } from '../contexts';
import { requestShowMe } from '../hooks/show-me';
import { useAppMode, useShowAllTools } from '../hooks/use-app-mode';
import { useExploring } from '../hooks/use-exploring';
import { useMediaQuery } from '../hooks/use-media-query';
import { usePhotoModeActive } from '../hooks/use-photo-mode';
import { useLanguage, useT } from '../hooks/use-t';
import { useTourPhase } from '../hooks/use-tour-phase';
import { closeWhatsNew, useWhatsNewState, whatsNewSeenBefore, whatsNewShown } from '../hooks/use-whats-new';
import { whatsNewIsNews } from '../lib/app-version';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { showMeAvailable, showMeFor, type ShowMeContext } from '../lib/show-me';
import { HudCard, focusModePanel } from './hud-card';
import type { Lang } from '../lib/i18n';
import type { WhatsNew } from '../lib/whats-new';

let loading: Promise<WhatsNew | null> | null = null;

/**
 * The lines, stamped in at build time from CHANGELOG.md, are in a chunk of
 * their own (`lib/whats-new`, which imports nothing, so the editor's bundle
 * keeps its shape): loaded from this build's files when the card first
 * opens, never fetched from anywhere else.
 */
function loadWhatsNew(): Promise<WhatsNew | null> {
  loading ??= import('../lib/whats-new').then(
    (module) => module.WHATS_NEW,
    () => {
      loading = null;
      return null;
    }
  );
  return loading;
}

/**
 * The card in `lang` (#1047): the translation of the English lines'
 * version, from a chunk of its own that loads only in a language other than
 * English; the English lines when there is none or it fails to load.
 */
async function loadFor(lang: Lang): Promise<WhatsNew | null> {
  const english = await loadWhatsNew();
  if (lang === 'en' || !english) return english;
  try {
    const { WHATS_NEW_TRANSLATED, translatedFor } = await import('../lib/whats-new-translated');
    return translatedFor(WHATS_NEW_TRANSLATED, lang, english) ?? english;
  } catch {
    return english;
  }
}

/**
 * What's new (#931): up to five lines about the release, once after an
 * update (or from Help), in the Getting started card's place and frame. The
 * editor mounts it only outside a tour, EXPLORE and photo mode
 * (`whatsNewMounts`), so it waits them out.
 */
export function WhatsNewCard(): JSX.Element | null {
  const state = useWhatsNewState();
  const t = useT();
  const lang = useLanguage();
  const cardRef = useRef<HTMLElement>(null);
  const lineId = useId();
  // "Show me" (#931): never in a tour, EXPLORE or photo mode (the card waits
  // those out anyway); the career's place only in the game.
  const tourPhase = useTourPhase();
  const exploring = useExploring();
  const photo = usePhotoModeActive();
  const appMode = useAppMode();
  const allTools = useShowAllTools();
  const { view2D } = useViewSettings('view2D');
  // undefined while the lines load. A language switch keeps the lines shown until the new ones arrive.
  const [content, setContent] = useState<WhatsNew | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void loadFor(lang).then((loaded) => {
      if (live) setContent(loaded);
    });
    return () => {
      live = false;
    };
  }, [lang]);

  const news = whatsNewIsNews(content?.version ?? null, state === 'asked', whatsNewSeenBefore());

  // Nothing to tell (a fix-only release, a build without lines): close quietly.
  useEffect(() => {
    if (content !== undefined && !news) closeWhatsNew();
  }, [content, news]);

  const visible = content !== undefined && content !== null && news && state !== 'closed';
  // Seen once it is on screen: the next load won't offer it again.
  useEffect(() => {
    if (visible) whatsNewShown();
  }, [visible]);

  // A phone: a sheet over the dock, capped and scrolling inside (#931).
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const showMeContext: ShowMeContext = { touring: tourPhase === 'touring', exploring: exploring || photo, gameMode: appMode === 'game', allTools, compact, plan2D: view2D };

  // Whether the phone's notes are cut (a longer language's capped card,
  // #1044): only then is the scroller a Tab stop, and it fades at the bottom
  // while more follows.
  const notesRef = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState({ scrolls: false, more: false });
  useLayoutEffect(() => {
    const notes = notesRef.current;
    if (!notes) return undefined;
    const check = () => {
      const scrolls = notes.scrollHeight > notes.clientHeight + 1;
      const more = scrolls && notes.scrollTop + notes.clientHeight < notes.scrollHeight - 1;
      setCut((was) => (was.scrolls === scrolls && was.more === more ? was : { scrolls, more }));
    };
    check();
    notes.addEventListener('scroll', check, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    observer?.observe(notes);
    return () => {
      notes.removeEventListener('scroll', check);
      observer?.disconnect();
    };
  }, [compact, visible, content, lang]);

  if (!content || !visible) return null;

  const dismiss = (): void => {
    const card = cardRef.current;
    const active = document.activeElement;
    const hadFocus = card !== null && active instanceof Node && card.contains(active);
    closeWhatsNew();
    if (hadFocus) focusModePanel();
  };

  const notes = (
    <>
      <ul className="pc-first-steps__tips" style={{ margin: 0, paddingLeft: 16, listStyle: 'disc' }}>
        {content.items.map((item, index) => {
          const place = showMeFor(content.hints?.[index]);
          const shown = place !== null && showMeAvailable(place, showMeContext);
          return (
            <li key={item}>
              <span id={`${lineId}-${index}`}>{item}</span>
              {shown && (
                <>
                  {' '}
                  <button type="button" className="pc-whats-new__show" aria-describedby={`${lineId}-${index}`} onClick={() => requestShowMe(place)}>
                    {t('whatsNew.showMe')}
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {state === 'update' && (
        <p className="pc-blurb" style={{ fontSize: 11, margin: '8px 0 0' }}>
          {t('whatsNew.bringBack')}
        </p>
      )}
    </>
  );

  return (
    <HudCard
      ref={cardRef}
      {...(compact ? { className: 'pc-whats-new--compact' } : {})}
      titleId="pc-whats-new-title"
      title={t('whatsNew.title')}
      aside={t('whatsNew.version', { version: content.version })}
      label={t('whatsNew.dismiss')}
      onClick={dismiss}>
      {compact ? (
        // On a phone the notes scroll under the card's own heading (#1044):
        // a longer language's card stays as tall as English's. A cut scroller
        // takes the keyboard, so the arrows read on.
        <div
          ref={notesRef}
          className="pc-whats-new__notes"
          {...(cut.scrolls ? { tabIndex: 0, role: 'group', 'aria-labelledby': 'pc-whats-new-title' } : {})}
          {...(cut.more ? { 'data-more-after': '' } : {})}
        >
          {notes}
        </div>
      ) : (
        notes
      )}
    </HudCard>
  );
}
