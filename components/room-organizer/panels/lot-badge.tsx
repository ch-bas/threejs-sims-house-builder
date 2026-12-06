'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useShowMeRequests } from '../hooks/show-me';
import { useActiveFloor, useLayoutStore } from '../hooks/use-layout-store';
import { useLanguage, useT } from '../hooks/use-t';
import { floorLabel, shownHouseName } from '../lib/i18n/names';
import { drawerWanted } from '../lib/show-me';
import { Icon } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';
import { HOUSE_MENU_ID, HouseMenu } from './house-menu';
import { SIDE_PANELS_ID } from './sidebar-tabs';

/** The attribute on <html> that moves the 🌐 house menu into the drawer. */
export const HOUSE_MENU_FOLDED_ATTRIBUTE = 'data-house-menu-folded';
/** Clear space kept between the badge and the top-right pills. */
const BADGE_CLEARANCE = 4;

export interface BadgeFitBoxes {
  /** The "Open panels" toggle, the badge's last box. */
  toggle: { left: number; right: number; top: number; bottom: number };
  /** The 🌐 button's width, whether it shows now or not. */
  menuWidth: number;
  /** The gap between the badge's boxes. */
  gap: number;
  /** The painted pills (and anything else) at the top right. */
  pills: readonly { left: number; right: number; top: number; bottom: number }[];
}

/**
 * Whether the 🌐 button fits in the badge (#1036): the badge with it must
 * end clear of every top-right box on the toggle's row. Measured, not a
 * breakpoint: the pills' width depends on the language and the floor count.
 * The answer is the same whether the button shows now or not, so showing or
 * folding it can't flip the answer back.
 */
export function houseMenuFits({ toggle, menuWidth, gap, pills }: BadgeFitBoxes, menuShown: boolean): boolean {
  // The toggle sits after the 🌐 button: without it, it moves left by one slot.
  const end = menuShown ? toggle.right : toggle.right + menuWidth + gap;
  return pills.every(
    (pill) =>
      pill.right <= pill.left ||
      pill.top >= toggle.bottom ||
      pill.bottom <= toggle.top ||
      pill.right <= toggle.left ||
      pill.left >= end + BADGE_CLEARANCE
  );
}

const PILLS_SELECTOR = '.pc-top-right';

/**
 * Folds the 🌐 button into the drawer (`html[data-house-menu-folded]`, see
 * `.pc-house-menu-card`) whenever the badge with it would run into the
 * pills, as measured before paint and again whenever either side resizes.
 */
function useHouseMenuFit(toggleRef: RefObject<HTMLElement>, menuRef: RefObject<HTMLElement>, language: string): boolean {
  const [folded, setFolded] = useState(false);
  const menuWidth = useRef(0);
  useLayoutEffect(() => {
    const toggle = toggleRef.current;
    const badge = toggle?.parentElement;
    if (!toggle || !badge) return undefined;
    const root = document.documentElement;
    const update = () => {
      const menu = menuRef.current;
      const menuShown = !!menu && menu.getClientRects().length > 0;
      if (menu && menuShown) menuWidth.current = menu.offsetWidth;
      const container = document.querySelector(PILLS_SELECTOR);
      const fits = houseMenuFits(
        {
          toggle: toggle.getBoundingClientRect(),
          // Before the button was ever shown, it is the toggle's size.
          menuWidth: menuWidth.current || toggle.offsetWidth,
          gap: parseFloat(getComputedStyle(badge).columnGap) || 0,
          pills: container ? [...container.children].map((child) => child.getBoundingClientRect()) : [],
        },
        menuShown
      );
      if (fits) root.removeAttribute(HOUSE_MENU_FOLDED_ATTRIBUTE);
      else root.setAttribute(HOUSE_MENU_FOLDED_ATTRIBUTE, '');
      setFolded(!fits);
    };
    update();
    // The pills grow with the floor count and the language; the badge with
    // the house name (desktop) and the breakpoint.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    const container = document.querySelector(PILLS_SELECTOR);
    const observeAll = () => {
      observer?.disconnect();
      observer?.observe(badge);
      if (!container) return;
      observer?.observe(container);
      for (const child of container.children) observer?.observe(child);
    };
    observeAll();
    const children = container && typeof MutationObserver !== 'undefined' ? new MutationObserver(() => {
      observeAll();
      update();
    }) : null;
    children?.observe(container as Element, { childList: true });
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      children?.disconnect();
      window.removeEventListener('resize', update);
      root.removeAttribute(HOUSE_MENU_FOLDED_ATTRIBUTE);
    };
  }, [toggleRef, menuRef, language]);
  return folded;
}

export interface LotBadgeProps {
  sidebarCollapsed: boolean;
  onToggleSidebar(): void;
}

export function LotBadge({ sidebarCollapsed, onToggleSidebar }: LotBadgeProps): JSX.Element {
  // Atomic selectors: this badge re-renders only when the name, the floor count,
  // or the active floor changes — NOT when furniture moves on the canvas.
  const name = useLayoutStore((s) => s.layout.name);
  // The brief names a commission house's clients (#1022): the same names as its card.
  const commission = useLayoutStore((s) => s.layout.commission);
  // A challenge house is named by its brief in the language shown (#909).
  const challenge = useLayoutStore((s) => s.layout.challenge);
  // So is a cosy prompt's room (#1124).
  const cozy = useLayoutStore((s) => s.layout.cozy);
  const floorCount = useLayoutStore((s) => s.layout.floors.length);
  const activeFloor = useActiveFloor();
  const t = useT();
  // A language change measures again: the pills' words have new widths.
  const language = useLanguage();
  // The house menu (#1036): language and mode, on phones too (the name hides there).
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const folded = useHouseMenuFit(toggleRef, menuButtonRef, language);
  // A turn of the phone can fold the button away under its open menu.
  useEffect(() => {
    if (folded) setMenuOpen(false);
  }, [folded]);
  // "Show me" on What's new (#931): the drawer opens for its panels and folds
  // away for anything it would cover; the house menu opens here unless folded.
  useShowMeRequests((place) => {
    if (drawerWanted(place, folded) === sidebarCollapsed) onToggleSidebar();
    if (place.kind === 'house' && !folded) setMenuOpen(true);
  });

  return (
    <div
      className="pc-lot-badge"
      data-scene-occluder=""
      style={{
        position: 'absolute',
        top: 16,
        left: 16,
        // Over the phone's touch controls (32) while the house menu is open.
        zIndex: menuOpen ? 41 : 30,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        className="pc-glass pc-glass--dark pc-lot-badge__name"
        style={{
          padding: '8px 14px 8px 10px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          maxWidth: 320,
        }}
      >
        <div
          aria-hidden
          style={{
            height: 36,
            width: 36,
            borderRadius: 10,
            background: 'rgba(127,243,255,0.18)',
            border: '1px solid var(--pc-cyan-glow)',
            color: 'var(--pc-cyan-glow)',
            display: 'grid',
            placeItems: 'center',
            boxShadow: 'var(--pc-halo-cyan-soft)',
            flexShrink: 0,
          }}
        >
          <Icon name="home" size={18} />
        </div>
        <div style={{ minWidth: 0 }}>
          <p
            style={{
              margin: 0,
              fontFamily: 'var(--pc-font-display)',
              fontWeight: 800,
              fontSize: 15,
              lineHeight: 1.1,
              color: 'var(--pc-paper)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {name ? shownHouseName(name, commission, challenge, cozy) : t('panelsBEdit.untitledHome')}
          </p>
          <p
            className="pc-hud-header"
            style={{ fontSize: smallText(9), opacity: 0.85, margin: '2px 0 0' }}
          >
            {t('panelsBEdit.floorCount', { count: floorCount })}
            {' · '}
            {floorLabel(activeFloor)}
          </p>
        </div>
      </div>
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        title={t('careerMode.menuButton')}
        aria-label={t('careerMode.menuButton')}
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? HOUSE_MENU_ID : undefined}
        className={`pc-glass pc-glass--dark pc-tile pc-house-menu-button${menuOpen ? ' pc-tile--active' : ''}`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '10px 12px',
          borderRadius: 14,
          fontSize: 16,
          lineHeight: 1,
        }}
      >
        <Icon name="globe" size={16} />
      </button>
      {menuOpen && !folded && <HouseMenu anchorRef={menuButtonRef} onClose={closeMenu} />}
      <button
        ref={toggleRef}
        type="button"
        onClick={onToggleSidebar}
        title={sidebarCollapsed ? t('panelsBEdit.openPanels') : t('panelsBEdit.closePanels')}
        aria-label={sidebarCollapsed ? t('panelsBEdit.openPanels') : t('panelsBEdit.closePanels')}
        aria-expanded={!sidebarCollapsed}
        aria-controls={SIDE_PANELS_ID}
        data-focus-home=""
        className={`pc-glass pc-glass--dark pc-tile${
          sidebarCollapsed ? '' : ' pc-tile--active'
        }`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '10px 12px',
          borderRadius: 14,
          fontFamily: 'var(--pc-font-display)',
          fontWeight: 700,
          fontSize: 10,
          letterSpacing: 'var(--pc-tr-caps)',
          textTransform: 'uppercase',
        }}
      >
        <Icon name="panels" size={16} />
      </button>
    </div>
  );
}
