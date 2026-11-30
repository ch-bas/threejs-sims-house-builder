'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useEditorViewActions, useLengthUnit, useViewSettings } from '../contexts';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useAppleKeys } from '../hooks/use-apple-keys';
import { reopenFirstSteps } from '../hooks/use-first-steps';
import { useRefusal } from '../hooks/use-refusal';
import { useLanguage, useT } from '../hooks/use-t';
import { closeWhatsNew, openWhatsNew } from '../hooks/use-whats-new';
import { APP_VERSION } from '../lib/app-version';
import { LENGTH_UNITS, type LengthUnit } from '../lib/format';
import { LANG_NAMES, LANGS, htmlLang, type Lang, type MessageId } from '../lib/i18n';
import { qualityLabel } from '../lib/i18n/names';
import { withShortcut } from '../lib/keymap';
import { chooseLanguage } from '../lib/language';
import { enterPhotoMode } from '../lib/photo-mode';
import { QUALITY_CHOICES, saveQualityChoice, type QualityChoice } from '../lib/render-quality';
import { openShortcutsOverlay } from '../lib/shortcut-overlay';
import { toggleViewOption, VIEW_OPTION_KEYS, type ViewOptionKey } from '../lib/view-options';
import { Icon, type PlotcraftIconName } from '../plotcraft/icon';

/** Between the menu and its button, and its least distance from the window's top. */
const MENU_GAP = 8;

/** Message ids, read at render in the shown language (#1038). */
interface ViewOption {
  key: ViewOptionKey;
  label: MessageId;
  hint: MessageId;
  icon: PlotcraftIconName;
}

const GROUPS: ReadonlyArray<{ id: string; title: MessageId; options: readonly ViewOption[] }> = [
  {
    id: 'view',
    title: 'settings.groupView',
    options: [
      { key: 'measurementMode', label: 'settings.measurementLabel', hint: 'settings.measurementHint', icon: 'ruler' },
      { key: 'showItemLabels', label: 'settings.itemLabelsLabel', hint: 'settings.itemLabelsHint', icon: 'tag' },
      { key: 'showHeatmap', label: 'settings.heatmapLabel', hint: 'settings.heatmapHint', icon: 'coin' },
      { key: 'showFloorBelow', label: 'settings.floorBelowLabel', hint: 'settings.floorBelowHint', icon: 'stairs' },
      { key: 'showOutdoor', label: 'settings.outdoorLabel', hint: 'settings.outdoorHint', icon: 'tree' },
    ],
  },
  {
    id: 'snapping',
    title: 'settings.groupSnapping',
    options: [
      { key: 'snapToWall', label: 'settings.snapWallLabel', hint: 'settings.snapWallHint', icon: 'wall' },
      { key: 'snapToItems', label: 'settings.snapItemsLabel', hint: 'settings.snapItemsHint', icon: 'magnet' },
    ],
  },
];

export interface ViewOptionsMenuProps {
  id: string;
  /** The button that opened the menu: a press on it toggles, not dismisses. */
  anchorRef: RefObject<HTMLElement>;
  onClose(): void;
  /**
   * Help brought the Getting started card back (#931). The opener takes
   * focus and clears the way (the phone's tray would hide the card); without
   * it, focus goes back to the anchor.
   */
  onShowCard?(hadFocus: boolean): void;
}

/**
 * The View menu (#341): switches for the view features and snapping modes
 * that had state and renderers but no control. Opens above the mode panel;
 * Escape or a press anywhere else closes it — that press still reaches the
 * canvas, so the first distance point can be the click that dismisses it.
 */
export function ViewOptionsMenu({ id, anchorRef, onClose, onShowCard }: ViewOptionsMenuProps): JSX.Element {
  const t = useT();
  const view = useViewSettings(...VIEW_OPTION_KEYS, 'renderQuality', 'view2D');
  const lengthUnit = useLengthUnit();
  const { setView, setLengthUnit } = useEditorViewActions();
  const menuRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number | null>(null);

  // Never off the top of the window, nor over the top-right pills: past
  // that the menu scrolls inside itself.
  useLayoutEffect(() => {
    const fit = () => {
      const menu = menuRef.current;
      if (!menu) return;
      // Its bottom edge is pinned (above the mode panel); a cap moves its top.
      const box = menu.getBoundingClientRect();
      const bottom = box.bottom;
      let top = MENU_GAP;
      const pills = document.querySelector('.pc-top-right')?.getBoundingClientRect();
      if (pills && pills.height > 0 && pills.left < box.right && pills.right > box.left) top = Math.max(top, pills.bottom + MENU_GAP);
      setMaxHeight(Math.max(120, bottom - top));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
      anchorRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    // Capture, so Escape closes the menu before the editor deselects.
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorRef, onClose]);

  return (
    <div
      ref={menuRef}
      id={id}
      role="group"
      aria-label={t('settings.viewOptions')}
      className="pc-glass pc-glass--dark pc-view-menu"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 'calc(100% + 8px)',
        width: 248,
        maxWidth: 'calc(100vw - 16px)',
        ...(maxHeight !== null ? { maxHeight, overflowY: 'auto' as const } : {}),
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        zIndex: 40,
      }}
    >
      {GROUPS.map((group, index) => (
        <div key={group.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {index === 0 ? (
            // Photo mode (#626) and the length unit (#725) share the first
            // heading's row, so the menu keeps its height.
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div className="pc-hud-header" style={{ fontSize: 9, opacity: 0.8, padding: '0 4px' }}>
                {t(group.title)}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UnitPicker unit={lengthUnit} onChoose={setLengthUnit} />
                <button
                  type="button"
                  className="pc-tile pc-photo-entry"
                  disabled={view.view2D}
                  title={view.view2D ? t('settings.photoModeOff') : t('settings.photoModeTitle')}
                  onClick={() => {
                    const opener = anchorRef.current;
                    onClose();
                    enterPhotoMode(opener);
                  }}
                >
                  {t('settings.photoMode')}
                </button>
              </div>
            </div>
          ) : (
            // The language (#1038) shares the second heading's row, so the
            // menu keeps its height; with more languages than fit beside the
            // heading, the picker wraps to a row of its own (#1048), and wraps
            // itself past four or five (#1050).
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8, rowGap: 4 }}>
              <div className="pc-hud-header" style={{ fontSize: 9, opacity: 0.8, padding: '0 4px', flexShrink: 0, whiteSpace: 'nowrap' }}>
                {t(group.title)}
              </div>
              <LanguagePicker />
            </div>
          )}
          <div className="pc-glass--inset" style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {group.options.map((option) => (
              <ViewSwitch
                key={option.key}
                option={option}
                on={view[option.key]}
                onToggle={() => setView((current) => toggleViewOption(current, option.key))}
              />
            ))}
          </div>
        </div>
      ))}
      <QualityPicker
        choice={view.renderQuality ?? 'auto'}
        onChoose={(renderQuality) => {
          saveQualityChoice(renderQuality);
          setView((current) => ({ ...current, renderQuality }));
        }}
        aside={
          <HelpEntries
            onShow={(card) => {
              const hadFocus = menuRef.current?.contains(document.activeElement) ?? false;
              onClose();
              // The two cards share a place: the one asked for shows (#931).
              if (card === 'whatsNew') {
                openWhatsNew();
              } else {
                closeWhatsNew();
                reopenFirstSteps();
              }
              if (onShowCard) onShowCard(hadFocus);
              else if (hadFocus) anchorRef.current?.focus();
            }}
            onShortcuts={() => {
              // The overlay returns focus to the menu's button.
              anchorRef.current?.focus();
              onClose();
              openShortcutsOverlay();
            }}
          />
        }
      />
    </div>
  );
}

/**
 * Help (#931): the Getting started card and its tips again, and What's new.
 * On the Quality heading's row in a box of no height (`.pc-help-entries`),
 * so the menu keeps its height with a mouse (the View menu already fills a
 * 900 px window); a touch screen gives the buttons a 44 px row of their own.
 */
function HelpEntries({ onShow, onShortcuts }: { onShow(card: 'gettingStarted' | 'whatsNew'): void; onShortcuts(): void }): JSX.Element {
  const t = useT();
  const mac = useAppleKeys();
  return (
    <div role="group" aria-label={t('settings.help')} className="pc-help-entries" style={{ gap: 6, whiteSpace: 'nowrap' }}>
      <button
        type="button"
        className="pc-tile pc-photo-entry"
        // "Tips" keeps the three on one line; the name says it whole.
        aria-label={t('settings.tipsName')}
        title={t('settings.tipsTitle')}
        onClick={() => onShow('gettingStarted')}
      >
        {t('settings.tips')}
      </button>
      <button
        type="button"
        className="pc-tile pc-photo-entry"
        // "New" fits the row; the name says it whole.
        aria-label={t('settings.whatsNewName')}
        title={t('settings.whatsNewTitle', { version: APP_VERSION })}
        onClick={() => onShow('whatsNew')}
      >
        {t('settings.whatsNew')}
      </button>
      {/* #932: the shortcut overlay, also on `?`; not on a phone (.pc-help-keys) */}
      <button type="button" className="pc-tile pc-photo-entry pc-help-keys" title={withShortcut(t('settings.keysTitle'), 'shortcuts', mac)} onClick={onShortcuts}>
        {t('settings.keys')}
      </button>
    </div>
  );
}

const UNIT_NAMES: Record<LengthUnit, { short: string; name: MessageId; title: MessageId }> = {
  metric: { short: 'm', name: 'settings.unitMetric', title: 'settings.unitMetricTitle' },
  imperial: { short: 'ft', name: 'settings.unitImperial', title: 'settings.unitImperialTitle' },
};

/** "EN", "DE", "TR", "FR", "中文", "JA", "ID", "ES", "PT": the picker's short names; each says its full name in its own language. */
const LANG_SHORT: Readonly<Record<Lang, string>> = { en: 'EN', de: 'DE', tr: 'TR', fr: 'FR', zh: '中文', ja: 'JA', id: 'ID', es: 'ES', pt: 'PT' };

/**
 * The language (#1038), remembered on this browser, never in the house; a
 * share-link tour shows it at once and remembers it after (lib/language).
 * Small radios in the Snapping heading's row (or under it, when there are
 * more than fit beside it, wrapping to a second line past four or five,
 * #1048, #1050), each named in its own
 * language: one tab stop, the arrows move and choose (hooks/roving-keys).
 * A dictionary that can't load (offline) leaves the language as it was.
 */
function LanguagePicker(): JSX.Element {
  const t = useT();
  const shown = useLanguage();
  const refuse = useRefusal();
  const choose = (lang: Lang) => {
    if (lang === shown) return;
    void chooseLanguage(lang).then((ok) => {
      if (!ok) refuse(t('settings.languageUnavailable', { name: LANG_NAMES[lang] }));
    });
  };
  return (
    <div
      role="radiogroup"
      aria-label={t('settings.language')}
      style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, marginLeft: 'auto' }}
    >
      {LANGS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          lang={htmlLang(option)}
          aria-checked={option === shown}
          aria-label={LANG_NAMES[option]}
          title={t('settings.languageTitle', { name: LANG_NAMES[option] })}
          tabIndex={option === shown ? 0 : -1}
          onClick={() => choose(option)}
          onKeyDown={(event) => onRovingKeyDown(event, (index) => {
            const next = LANGS[index];
            if (next) choose(next);
          })}
          className={`pc-tile pc-photo-entry${option === shown ? ' pc-tile--active' : ''}`}
          style={{ minWidth: 36 }}
        >
          {LANG_SHORT[option]}
        </button>
      ))}
    </div>
  );
}

/**
 * Lengths in metres or in feet and inches (#725), remembered on this
 * browser, never in the house. Two small radios in the View heading's row:
 * one tab stop, the arrows move and choose (hooks/roving-keys).
 */
function UnitPicker({ unit, onChoose }: { unit: LengthUnit; onChoose(next: LengthUnit): void }): JSX.Element {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t('settings.lengthUnits')} style={{ display: 'flex', gap: 6 }}>
      {LENGTH_UNITS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === unit}
          aria-label={t(UNIT_NAMES[option].name)}
          title={t(UNIT_NAMES[option].title)}
          tabIndex={option === unit ? 0 : -1}
          onClick={() => onChoose(option)}
          onKeyDown={(event) => onRovingKeyDown(event, (index) => {
            const next = LENGTH_UNITS[index];
            if (next) onChoose(next);
          })}
          className={`pc-tile pc-photo-entry${option === unit ? ' pc-tile--active' : ''}`}
          style={{ minWidth: 36 }}
        >
          {UNIT_NAMES[option].short}
        </button>
      ))}
    </div>
  );
}

/**
 * Render quality (#760). Radios rather than a switch: one of four, remembered
 * on this device. One tab stop; the arrows move and choose (hooks/roving-keys).
 */
function QualityPicker({ choice, onChoose, aside }: { choice: QualityChoice; onChoose(next: QualityChoice): void; aside?: ReactNode }): JSX.Element {
  const t = useT();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div className="pc-hud-header" style={{ fontSize: 9, opacity: 0.8, padding: '0 4px' }}>
          {t('settings.quality')}
        </div>
        {aside}
      </div>
      <div role="radiogroup" aria-label={t('settings.renderQuality')} className="pc-glass--inset" style={{ display: 'flex', gap: 3 }}>
        {QUALITY_CHOICES.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={option === choice}
            tabIndex={option === choice ? 0 : -1}
            onClick={() => onChoose(option)}
            onKeyDown={(event) => onRovingKeyDown(event, (index) => {
              const next = QUALITY_CHOICES[index];
              if (next) onChoose(next);
            })}
            className={`pc-tile${option === choice ? ' pc-tile--active' : ''}`}
            style={{ flex: 1, padding: '6px 2px', borderRadius: 8, cursor: 'pointer', fontSize: 11 }}
          >
            {qualityLabel(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

function ViewSwitch({
  option,
  on,
  onToggle,
}: {
  option: ViewOption;
  on: boolean;
  onToggle(): void;
}): JSX.Element {
  const t = useT();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      title={t(option.hint)}
      className={`pc-tile${on ? ' pc-tile--active' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        width: '100%',
        padding: '6px 8px',
        borderRadius: 8,
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <Icon name={option.icon} size={18} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          {t(option.label)}
        </span>
        <span className="pc-blurb" style={{ display: 'block', fontSize: 10, lineHeight: 1.3 }}>
          {t(option.hint)}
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
          background: on ? 'var(--pc-cyan-glow-deep)' : 'rgba(0, 0, 0, 0.30)',
          border: '1px solid rgba(255, 255, 255, 0.35)',
          display: 'flex',
          justifyContent: on ? 'flex-end' : 'flex-start',
          boxSizing: 'content-box',
        }}
      >
        <span className="pc-switch-knob" style={{ width: 14, height: 14, borderRadius: 999, background: 'var(--pc-paper)' }} />
      </span>
    </button>
  );
}

/**
 * The 2D plan / 3D view switch at the head of the walls pill (#526). The 2 key and
 * the phone dock's tray had the only ways in, which left a touch-only
 * tablet without one. A toggle with a fixed name: pressed means the plan
 * is shown. The dock hides it and keeps its tray button.
 */
export function PlanViewToggle(): JSX.Element {
  const { view2D } = useViewSettings('view2D');
  const { toggle } = useEditorViewActions();
  const mac = useAppleKeys();
  const t = useT();
  return (
    <button
      type="button"
      aria-pressed={view2D}
      aria-label={t('settings.planName')}
      aria-keyshortcuts="2"
      title={withShortcut(view2D ? t('settings.planBack') : t('settings.planShow'), 'plan', mac)}
      onClick={() => toggle('view2D')}
      className={`pc-tile pc-view-switch${view2D ? ' pc-tile--active' : ''}`}
    >
      {/* Text only: the floor glyph is the Down tile's, right beside it. */}
      2D
    </button>
  );
}
