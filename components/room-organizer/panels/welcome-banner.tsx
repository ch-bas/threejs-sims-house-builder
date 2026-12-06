'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { offerFirstSteps } from '../hooks/use-first-steps';
import { useLoadTemplate } from '../hooks/use-load-template';
import { startQuickJob } from '../hooks/use-quick-job';
import { useT } from '../hooks/use-t';
import { getAppMode, setAppMode } from '../lib/career/app-mode';
import { ROOM_TEMPLATES, type RoomTemplateKey } from '../lib/constants';
import { templateLabel } from '../lib/i18n/names';
import { parseLayoutJson } from '../lib/persistence';
import { isUntouched, subscribeHouseReplaced } from '../lib/restore-point';
import { safeGetItem, safeSetItem } from '../lib/safe-storage';
import { STORAGE_KEY as HOUSE_KEY } from '../lib/saved-house';
import { isShareHash } from '../lib/share';
import { Icon } from '../plotcraft/icon';
import { capsTracking } from '../plotcraft/type-floor';
import { LanguageSelect } from './language-picker';
import { PlanThumb } from './plan-thumb';
import { TEMPLATE_KEYS } from './templates-panel';

const STORAGE_KEY = 'standalone-room-organizer-welcome-dismissed';

/**
 * Whether this visit opens on the start chooser: a first run only. Not on a
 * share link (the visitor came to see that house), and not over a house the
 * player built, even with the flag gone: "Start empty" would keep it and a
 * template would replace it. A save that can't be read counts as built.
 */
export function opensOnStartChooser(dismissed: string | null, hash: string, savedHouse: string | null): boolean {
  if (dismissed === '1' || isShareHash(hash)) return false;
  if (savedHouse === null) return true;
  const house = parseLayoutJson(savedHouse);
  return house !== null && isUntouched(house);
}

/**
 * A returning player (#931): this browser holds a house and the start
 * chooser won't open over it. What's new greets them; a first run is the
 * chooser's.
 */
export function isReturningVisit(): boolean {
  const savedHouse = safeGetItem(HOUSE_KEY);
  return savedHouse !== null && !opensOnStartChooser(safeGetItem(STORAGE_KEY), window.location.hash, savedHouse);
}

const THUMB_WIDTH = 132;
const THUMB_HEIGHT = 84;

/**
 * The first-run start chooser (#721). First the language, in plain sight,
 * and the question of Game or Home builder (#1036); then, for a home, an
 * empty lot, one of the templates, or a template picked at random. A
 * template goes through the whole-house load path (`useLoadTemplate`), so it
 * is one undo away and earns nothing. Shown once; any answer, Escape or a
 * click outside closes it for good (closing unanswered is Home builder:
 * the app as it always was).
 */
export function WelcomeBanner(): JSX.Element | null {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<'mode' | 'home'>('mode');
  const loadTemplate = useLoadTemplate();
  const dialogRef = useRef<HTMLDivElement>(null);
  const primaryButtonRef = useRef<HTMLButtonElement>(null);

  // In an effect: the prerender has no storage.
  useEffect(() => {
    setVisible(opensOnStartChooser(safeGetItem(STORAGE_KEY), window.location.hash, safeGetItem(HOUSE_KEY)));
  }, []);

  const dismiss = useCallback(() => {
    safeSetItem(STORAGE_KEY, '1');
    if (getAppMode() === null) setAppMode('home');
    // Whatever the home start, the First steps card follows it (#721).
    if (getAppMode() === 'home') offerFirstSteps();
    setVisible(false);
  }, []);

  const buildHome = () => {
    setAppMode('home');
    setStep('home');
  };

  // The career's first job (#1029): the quick job's half-built studio, a rating within two minutes.
  const playGame = () => {
    setAppMode('game');
    dismiss();
    void startQuickJob();
  };

  const start = (key: RoomTemplateKey) => {
    // Closed first: a house already on screen asks before it is replaced,
    // and that question must not open under this dialog.
    dismiss();
    void loadTemplate(ROOM_TEMPLATES[key]);
  };

  const surprise = () => {
    const key = TEMPLATE_KEYS[Math.floor(Math.random() * TEMPLATE_KEYS.length)];
    if (key) start(key);
  };

  // The step's first choice takes focus: the button pressed is gone.
  const stepShown = useRef(step);
  useEffect(() => {
    if (stepShown.current === step) return;
    stepShown.current = step;
    primaryButtonRef.current?.focus();
  }, [step]);

  // Any house loaded meanwhile answers the chooser: a file dropped on it
  // (#934), a link, a restore.
  useEffect(() => (visible ? subscribeHouseReplaced(dismiss) : undefined), [visible, dismiss]);

  // A11y: focus the primary action on mount, close on Escape, and keep Tab
  // focus trapped inside the modal dialog (it renders with aria-modal="true").
  useDialogFocus(visible, dialogRef, { initialFocusRef: primaryButtonRef, onEscape: dismiss, trap: true });

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 30, 40, 0.45)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 60,
        padding: 16,
      }}
      role="dialog"
      aria-modal="true"
      // A house file dropped here answers the chooser (#934).
      data-file-drop="open"
      aria-labelledby="pc-welcome-title"
      onClick={dismiss}
    >
      <div
        ref={dialogRef}
        className="pc-glass pc-glass--dark"
        style={{
          width: 'min(560px, 100%)',
          padding: '22px 24px',
          // A landscape phone is shorter than the chooser (#307): the
          // templates scroll and the buttons stay in view.
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 10,
            flexShrink: 0,
          }}
        >
          <div
            aria-hidden
            style={{
              height: 44,
              width: 44,
              borderRadius: 12,
              background: 'rgba(127,243,255,0.18)',
              border: '1px solid var(--pc-cyan-glow)',
              color: 'var(--pc-cyan-glow)',
              display: 'grid',
              placeItems: 'center',
              boxShadow: 'var(--pc-halo-cyan-soft)',
              flexShrink: 0,
            }}
          >
            <Icon name="sparkle" size={22} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              id="pc-welcome-title"
              style={{
                margin: 0,
                fontFamily: 'var(--pc-font-display)',
                fontWeight: 800,
                fontSize: 22,
                letterSpacing: '-0.01em',
                color: 'var(--pc-paper)',
                lineHeight: 1.1,
              }}
            >
              {t('tail.welcomeTitle')}
            </p>
            <p
              className="pc-hud-header"
              style={{ fontSize: 10, opacity: 0.85, margin: '2px 0 0' }}
            >
              {t('tail.welcomeTagline')}
            </p>
          </div>
        </div>

        {step === 'mode' ? (
          <>
            <div style={{ flexShrink: 0, marginBottom: 14 }}>
              <LanguageSelect />
            </div>
            <p className="pc-body" style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, color: 'var(--pc-paper)', flexShrink: 0 }}>
              {t('careerMode.modeQuestion')}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0, minHeight: 0, overflowY: 'auto' }}>
              <button ref={primaryButtonRef} type="button" onClick={playGame} className="pc-tile pc-tile--active" style={MODE_CHOICE_STYLE}>
                <span style={MODE_CHOICE_TITLE}>
                  <Icon name="sparkle" size={16} /> {t('careerMode.playGame')}
                </span>
                <span className="pc-blurb" style={MODE_CHOICE_BLURB}>{t('careerMode.playGameBlurb')}</span>
              </button>
              <button type="button" onClick={buildHome} className="pc-tile" style={MODE_CHOICE_STYLE}>
                <span style={MODE_CHOICE_TITLE}>
                  <Icon name="home" size={16} /> {t('careerMode.buildHome')}
                </span>
                <span className="pc-blurb" style={MODE_CHOICE_BLURB}>{t('careerMode.buildHomeBlurb')}</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '0 0 12px', flexShrink: 0 }}>
              <p className="pc-body" style={{ margin: 0, flex: 1, fontSize: 13, lineHeight: 1.45 }}>
                <span style={{ color: 'var(--pc-paper-soft)' }}>
                  {t('tail.welcomeIntro')}
                </span>
              </p>
              <button type="button" onClick={() => setStep('mode')} className="pc-tile pc-photo-entry" style={{ flexShrink: 0 }}>
                {t('careerMode.back')}
              </button>
            </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0, marginBottom: 14 }}>
          <button
            ref={primaryButtonRef}
            type="button"
            onClick={dismiss}
            className="pc-tile pc-tile--active"
            style={CHOICE_STYLE}
          >
            {t('tail.startEmpty')}
          </button>
          <button type="button" onClick={surprise} className="pc-tile" style={CHOICE_STYLE}>
            <Icon name="sparkle" size={14} /> {t('tail.surpriseTemplate')}
          </button>
        </div>

        <p
          id="pc-welcome-templates"
          className="pc-hud-header"
          style={{ fontSize: 10, margin: '0 0 8px', flexShrink: 0 }}
        >
          {t('tail.pickTemplate')}
        </p>
        <ul
          aria-labelledby="pc-welcome-templates"
          style={{
            listStyle: 'none',
            // Room for the tiles' hover lift inside the scroller, which
            // would clip it; the negative margin keeps them where they were.
            padding: '4px 4px',
            margin: '-4px -4px 0',
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(${THUMB_WIDTH + 14}px, 1fr))`,
            gap: 8,
            minHeight: 0,
            overflowY: 'auto',
          }}
        >
          {TEMPLATE_KEYS.map((key) => (
            <li key={key} style={{ display: 'flex' }}>
              <button
                type="button"
                onClick={() => start(key)}
                className="pc-tile"
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: 6,
                  borderRadius: 12,
                  cursor: 'pointer',
                }}
              >
                <PlanThumb
                  layout={ROOM_TEMPLATES[key]}
                  width={THUMB_WIDTH}
                  height={THUMB_HEIGHT}
                  style={{ borderRadius: 8, background: 'var(--pc-paper-soft)', display: 'block' }}
                />
                <span
                  style={{
                    fontFamily: 'var(--pc-font-display)',
                    fontWeight: 700,
                    fontSize: 12,
                    letterSpacing: capsTracking(0.01),
                    lineHeight: 1.2,
                    textAlign: 'center',
                  }}
                >
                  {templateLabel(key)}
                </span>
              </button>
            </li>
          ))}
        </ul>
          </>
        )}
      </div>
    </div>
  );
}

const MODE_CHOICE_STYLE = {
  // Side by side where they fit, stacked on a phone.
  flex: '1 1 220px',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: 4,
  padding: '14px 16px',
  borderRadius: 14,
  textAlign: 'left',
  minWidth: 0,
  cursor: 'pointer',
} as const;

const MODE_CHOICE_TITLE = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 800,
  fontSize: 15,
} as const;

const MODE_CHOICE_BLURB = { display: 'block', fontSize: 12, lineHeight: 1.35 } as const;

const CHOICE_STYLE = {
  // Side by side where they fit, stacked on a phone.
  flex: '1 1 200px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '10px 14px',
  borderRadius: 12,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 800,
  fontSize: 13,
  letterSpacing: 'var(--pc-tr-mode)',
  textTransform: 'uppercase',
  textAlign: 'center',
  // A narrow phone wraps the longer label rather than spill out of the dialog.
  minWidth: 0,
} as const;
