'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { isModeStale, useAppMode, useShowAllTools, useSwitchAppMode } from '../hooks/use-app-mode';
import { useBackDismiss } from '../hooks/use-back-dismiss';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { setShowAllTools } from '../lib/career/app-mode';
import { getShownMode } from '../lib/career/mode-guard';
import { smallText } from '../plotcraft/type-floor';
import { HouseSummaryButton } from './house-summary';
import { LanguageSelect } from './language-picker';
import type { AppMode } from '../lib/career/types';
import type { MessageId } from '../lib/i18n';

export const HOUSE_MENU_ID = 'pc-house-menu';

/** Above the item sheet, under the drawer and dialogs (use-back-dismiss layers). */
const BACK_LAYER = 15;

const MODES: ReadonlyArray<{ mode: AppMode; label: MessageId; hint: MessageId }> = [
  { mode: 'game', label: 'careerMode.modeGame', hint: 'careerMode.modeGameHint' },
  { mode: 'home', label: 'careerMode.modeHome', hint: 'careerMode.modeHomeHint' },
];

/**
 * What the house menu holds (#1036): the language in plain sight, Game or
 * Home builder, and game mode's "show every tool" (#1028). Shown only
 * outside a tour (the badge and the drawer aren't there in one). `onSwitched`
 * runs once a switch went through.
 */
function HouseMenuContent({ onSwitched }: { onSwitched?(): void }): JSX.Element {
  const t = useT();
  const mode = useAppMode() ?? 'home';
  const allTools = useShowAllTools();
  const switchMode = useSwitchAppMode();
  // EXPLORE never changes the house (#643).
  const exploring = useExploring();
  // Another tab switched: this tab shows the other mode's house until it loads that tab's.
  const stale = isModeStale();
  // The mark follows the house on screen: in a stale tab that is still the
  // mode this tab showed, not the one the other tab switched to.
  const current = stale ? (getShownMode() ?? mode) : mode;

  const choose = (next: AppMode) => {
    if (next === mode && !stale) return;
    void switchMode(next).then((switched) => {
      if (switched) onSwitched?.();
    });
  };

  return (
    <>
      <LanguageSelect />
      <HouseSummaryButton {...(onSwitched ? { onOpened: onSwitched } : {})} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="pc-hud-header" style={{ fontSize: smallText(9), opacity: 0.8, padding: '0 4px' }}>
          {t('careerMode.modeHeading')}
        </div>
        {stale && (
          <p role="note" className="pc-blurb" style={{ margin: 0, padding: '0 4px', fontSize: 11 }}>
            {t('careerMode.staleNote')}
          </p>
        )}
        <div role="group" aria-label={t('careerMode.modeHeading')} className="pc-glass--inset" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {MODES.map((option) => (
            <button
              key={option.mode}
              type="button"
              // A switch opens the other mode's house: a press, never an arrow key.
              aria-pressed={option.mode === current}
              disabled={exploring || stale}
              title={exploring ? notWhileExploring() : undefined}
              onClick={() => choose(option.mode)}
              className={`pc-tile${option.mode === current ? ' pc-tile--active' : ''}`}
              style={{ display: 'block', width: '100%', padding: '6px 8px', borderRadius: 8, textAlign: 'left', cursor: 'pointer' }}
            >
              <span style={{ display: 'block', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 12 }}>
                {t(option.label)}
              </span>
              <span className="pc-blurb" style={{ display: 'block', fontSize: 10, lineHeight: 1.3 }}>
                {t(option.hint)}
              </span>
            </button>
          ))}
        </div>
      </div>
      {mode === 'game' && (
        <button
          type="button"
          role="switch"
          aria-checked={allTools}
          onClick={() => setShowAllTools(!allTools)}
          title={t('careerMode.allToolsHint')}
          className={`pc-tile${allTools ? ' pc-tile--active' : ''}`}
          style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '6px 8px', borderRadius: 8, textAlign: 'left', cursor: 'pointer' }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 12 }}>
              {t('careerMode.allTools')}
            </span>
            <span className="pc-blurb" style={{ display: 'block', fontSize: 10, lineHeight: 1.3 }}>
              {t('careerMode.allToolsHint')}
            </span>
          </span>
          <span
            aria-hidden
            className="pc-switch-track"
            style={{
              flexShrink: 0,
              width: 26,
              height: 14,
              borderRadius: 999,
              padding: 2,
              background: allTools ? 'var(--pc-cyan-glow-deep)' : 'rgba(0, 0, 0, 0.30)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              display: 'flex',
              justifyContent: allTools ? 'flex-end' : 'flex-start',
              boxSizing: 'content-box',
            }}
          >
            <span className="pc-switch-knob" style={{ width: 14, height: 14, borderRadius: 999, background: 'var(--pc-paper)' }} />
          </span>
        </button>
      )}
    </>
  );
}

export interface HouseMenuProps {
  /** The button that opened it: a press on it toggles, not dismisses. */
  anchorRef: RefObject<HTMLElement>;
  onClose(): void;
}

/** The house menu under the top-left badge's 🌐 button; Escape, Back or a press elsewhere closes it. */
export function HouseMenu({ anchorRef, onClose }: HouseMenuProps): JSX.Element {
  const t = useT();
  const menuRef = useRef<HTMLDivElement>(null);

  useBackDismiss(true, BACK_LAYER, onClose);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat) return;
      event.stopPropagation();
      onClose();
      anchorRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorRef, onClose]);

  return (
    <div
      ref={menuRef}
      id={HOUSE_MENU_ID}
      data-show-me="house"
      role="group"
      aria-label={t('careerMode.menuTitle')}
      className="pc-glass pc-glass--dark pc-house-menu"
      style={{
        position: 'absolute',
        top: 'calc(100% + 8px)',
        left: 0,
        width: 272,
        maxWidth: 'calc(100vw - 16px)',
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        zIndex: 40,
      }}
    >
      <HouseMenuContent onSwitched={onClose} />
    </div>
  );
}

/**
 * The same menu at the top of the drawer, where the badge has no room for
 * the 🌐 button (the narrowest phones, `.pc-house-menu-card` in globals.css).
 */
export function HouseMenuCard(): JSX.Element {
  const t = useT();
  return (
    <section
      aria-label={t('careerMode.menuTitle')}
      className="pc-glass pc-glass--dark pc-house-menu-card"
      data-show-me="house"
      style={{ padding: 10, flexDirection: 'column', gap: 10, borderRadius: 14 }}
    >
      <HouseMenuContent />
    </section>
  );
}
