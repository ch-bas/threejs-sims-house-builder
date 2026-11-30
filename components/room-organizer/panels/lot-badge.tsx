'use client';

import { useCallback, useRef, useState } from 'react';
import { useActiveFloor, useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { floorLabel, shownHouseName } from '../lib/i18n/names';
import { Icon } from '../plotcraft/icon';
import { HOUSE_MENU_ID, HouseMenu } from './house-menu';
import { SIDE_PANELS_ID } from './sidebar-tabs';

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
  const floorCount = useLayoutStore((s) => s.layout.floors.length);
  const activeFloor = useActiveFloor();
  const t = useT();
  // The house menu (#1036): language and mode, on phones too (the name hides there).
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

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
            {name ? shownHouseName(name, commission) : t('panelsBEdit.untitledHome')}
          </p>
          <p
            className="pc-hud-header"
            style={{ fontSize: 9, opacity: 0.85, margin: '2px 0 0' }}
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
        <span aria-hidden>🌐</span>
      </button>
      {menuOpen && <HouseMenu anchorRef={menuButtonRef} onClose={closeMenu} />}
      <button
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
