'use client';

import { useEditorViewActions, useRoomEditor, useViewSettings } from '../contexts';
import { useCareerLocks } from '../hooks/use-career';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { MAX_FLOORS } from '../lib/constants';
import { floorLabel } from '../lib/i18n/names';
import { Icon } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';
import { holdBack } from './room-transfer-row';
import { DISABLED_TILE } from './wall-display-pill';

/**
 * Compact floor selector that lives as a floating overlay near the top-right
 * of the lot. One click swaps floors — the full rename/reorder controls
 * still live in the sidebar's FloorSwitcher.
 */
export function FloorPill(): JSX.Element {
  const t = useT();
  const { layout, activeFloorIndex, actions } = useRoomEditor();
  const view = useViewSettings('showAllFloors', 'view2D');
  const { toggle } = useEditorViewActions();
  const floors = layout.floors;
  // The career's storey limit in game mode (#1026), the app's otherwise.
  const { floorLimit } = useCareerLocks();
  const canAdd = floors.length < floorLimit.max;
  const maxTitle =
    floorLimit.nextLevel !== null && floors.length < MAX_FLOORS
      ? t('careerProgress.floorsLocked', { level: floorLimit.nextLevel })
      : t('aHeader.maxFloors', { max: MAX_FLOORS });
  // Adding a floor edits the house: not while exploring (#643).
  const exploring = useExploring();
  const notWhileExploring = useNotWhileExploring();
  // Top floor first — matches real-world expectations and FloorSwitcher.
  const orderedIndices = Array.from(
    { length: floors.length },
    (_, i) => floors.length - 1 - i
  );

  return (
    <div
      className="pointer-events-auto pc-glass pc-glass--dark pc-floor-pill"
      style={{
        padding: 6,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <div
        className="pc-hud-header pc-pill-label"
        style={{
          fontSize: smallText(9),
          paddingLeft: 6,
          paddingRight: 4,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          opacity: 0.85,
        }}
      >
        <Icon name="stairs" size={12} />
        {t('aHeader.floor')}
      </div>

      <div
        style={{
          background: 'rgba(0, 0, 0, 0.20)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 10,
          padding: 3,
          boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.30)',
          display: 'flex',
          gap: 3,
        }}
      >
        {orderedIndices.map((index) => {
          const floor = floors[index];
          if (!floor) return null;
          const isActive = activeFloorIndex === index;
          return (
            <button
              key={floor.id}
              type="button"
              onClick={() => actions.setActiveFloorIndex(index)}
              title={t('aHeader.floorHint', { name: floorLabel(floor), count: floor.items.length })}
              aria-label={t('common.labelledValue', { label: index + 1, value: floorLabel(floor) })}
              aria-current={isActive ? 'true' : undefined}
              className={`pc-tile${isActive ? ' pc-tile--active' : ''}`}
              style={{
                width: 32,
                height: 32,
                borderRadius: 7,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--pc-font-display)',
                fontWeight: 800,
                fontSize: 13,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {index + 1}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => actions.addFloor()}
        onKeyDown={holdBack}
        disabled={!canAdd || exploring}
        title={exploring ? notWhileExploring : canAdd ? t('aHeader.addAFloor') : maxTitle}
        aria-label={t('aHeader.addFloor')}
        className="pc-tile"
        style={{
          width: 26,
          height: 26,
          borderRadius: 7,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: canAdd && !exploring ? 1 : 0.35,
          cursor: canAdd && !exploring ? 'pointer' : 'not-allowed',
        }}
      >
        <Icon name="plus" size={12} />
      </button>

      {floors.length > 1 && (
        <button
          type="button"
          onClick={() => toggle('showAllFloors')}
          // The plan shows one floor: off in 2D (#444).
          disabled={view.view2D}
          title={view.view2D ? t('aHeader.showAllPill2D') : t('aHeader.showAllPill')}
          aria-pressed={view.showAllFloors}
          className={`pc-tile${view.showAllFloors ? ' pc-tile--active' : ''}`}
          style={{
            height: 26,
            padding: '0 8px',
            borderRadius: 7,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 800,
            fontSize: smallText(9),
            letterSpacing: 'var(--pc-tr-caps)',
            textTransform: 'uppercase',
            ...(view.view2D ? DISABLED_TILE : {}),
          }}
        >
          {t('aHeader.all')}
        </button>
      )}
    </div>
  );
}
