'use client';

import { useRef, useState } from 'react';
import { useEditorView } from '../contexts';
import { useCatalogShown } from '../hooks/use-app-mode';
import { useScrollCue } from '../hooks/use-scroll-cue';
import { useT } from '../hooks/use-t';
import { buildToolLabel, buildToolsTitle, categoriesForMode, type BuildToolKey } from '../lib/modes';
import { Icon, iconForCategory, type PlotcraftIconName } from '../plotcraft/icon';
import { capsTracking, smallText, tightLine } from '../plotcraft/type-floor';
import type { MessageId } from '../lib/i18n';

export type BuildToolCategory = BuildToolKey;

interface ToolSpec {
  icon: PlotcraftIconName;
  /** Tooltip; the tile label is too short to say what a category holds. */
  hint: MessageId;
}

const TOOL_SPECS: Readonly<Record<BuildToolCategory, ToolSpec>> = {
  structure:   { icon: iconForCategory('structure'),   hint: 'aTools.toolStructure' },
  walls:       { icon: 'wall',      hint: 'aTools.toolWalls' },
  seating:     { icon: iconForCategory('seating'),     hint: 'aTools.toolSeating' },
  tables:      { icon: iconForCategory('tables'),      hint: 'aTools.toolTables' },
  bedroom:     { icon: iconForCategory('bedroom'),     hint: 'aTools.toolBedroom' },
  storage:     { icon: iconForCategory('storage'),     hint: 'aTools.toolStorage' },
  kitchen:     { icon: iconForCategory('kitchen'),     hint: 'aTools.toolKitchen' },
  bathroom:    { icon: iconForCategory('bathroom'),    hint: 'aTools.toolBathroom' },
  decor:       { icon: iconForCategory('decor'),       hint: 'aTools.toolDecor' },
  electronics: { icon: iconForCategory('electronics'), hint: 'aTools.toolElectronics' },
  security:    { icon: iconForCategory('security'),    hint: 'aTools.toolSecurity' },
  outdoor:     { icon: iconForCategory('outdoor'),     hint: 'aTools.toolOutdoor' },
  people:      { icon: iconForCategory('people'),      hint: 'aTools.toolPeople' },
};

export interface BuildToolsPanelProps {
  active: BuildToolCategory;
  drawWallMode: boolean;
  onSelect(tool: BuildToolCategory): void;
}

export function BuildToolsPanel(props: BuildToolsPanelProps): JSX.Element {
  const t = useT();
  const gameMode = useEditorView((state) => state.gameMode);
  const [collapsed, setCollapsed] = useState(false);
  // DESIGN lists the structure tools, FURNISH the furniture ones — the mode
  // pill is the way to the other half, not a longer grid (#151).
  const shown = useCatalogShown();
  // Game mode leaves the security cameras out (#1028).
  const tools = categoriesForMode(gameMode).filter((key) => shown.category(key));
  const heading = buildToolsTitle(gameMode);
  // In the phone dock the chips scroll sideways; the edges fade while they do.
  const gridRef = useRef<HTMLDivElement>(null);
  useScrollCue(gridRef, `${gameMode}:${collapsed}`, 'x');
  return (
    <div
      className="pointer-events-auto pc-glass pc-build-tools"
      data-scene-occluder=""
      style={{ width: 232, padding: 'var(--pc-s-3)' }}
    >
      {/* Header doubles as the show/hide toggle. */}
      <div className="pc-build-tools-header">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          title={t(collapsed ? 'aTools.showTools' : 'aTools.hideTools', { tools: heading })}
          className="pc-hud-header"
          style={{
            fontSize: 11,
            marginBottom: collapsed ? 0 : 8,
            paddingLeft: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          <span>{heading}</span>
          <span
            aria-hidden
            className="pc-tile"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 24,
              height: 24,
              borderRadius: 6,
              fontSize: 12,
              color: 'var(--pc-cyan-glow)',
            }}
          >
            {collapsed ? '▸' : '▾'}
          </span>
        </button>
      </div>

      {/* Desktop: 3-col grid */}
      {!collapsed && (
      <div
        ref={gridRef}
        className="pc-build-tools-grid"
        style={{
          background: 'rgba(0, 0, 0, 0.20)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 14,
          padding: 6,
          boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.35)',
          display: 'grid',
          // DESIGN has two tools; a fixed three-column grid would leave a
          // hole beside them.
          gridTemplateColumns: `repeat(${Math.min(3, Math.max(1, tools.length))}, 1fr)`,
          gap: 4,
        }}
      >
        {tools.map((key) => {
          const tool = TOOL_SPECS[key];
          const isActive =
            props.active === key || (key === 'walls' && props.drawWallMode);
          return (
            <button
              key={key}
              type="button"
              onClick={() => props.onSelect(key)}
              title={t(tool.hint)}
              aria-pressed={isActive}
              className={`pc-tile${isActive ? ' pc-tile--active' : ''}`}
              style={{
                height: 52,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                padding: '4px 2px',
                overflow: 'hidden',
              }}
            >
              <Icon name={tool.icon} size={18} />
              <span
                className="pc-build-tools-label"
                style={{
                  fontFamily: 'var(--pc-font-display)',
                  fontWeight: 600,
                  fontSize: smallText(8),
                  letterSpacing: capsTracking(0.06),
                  textTransform: 'uppercase',
                  color: isActive ? 'var(--pc-cyan-glow)' : 'var(--pc-paper-soft)',
                  lineHeight: tightLine(1),
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {buildToolLabel(key)}
              </span>
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}
