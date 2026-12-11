'use client';

import { useId } from 'react';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { onRovingKeyDown } from '../hooks/roving-keys';
import { useT } from '../hooks/use-t';
import { notifyRefusedOnce } from '../lib/editor-notices';
import { formatMetres, lengthSliderStep } from '../lib/format';
import { HALF_WALL_DEFAULT_HEIGHT, HALF_WALL_MIN_HEIGHT, HALF_WALL_STEP, halfWallMaxFor, isHalfWallOn } from '../lib/half-walls';
import { interiorWallHeight } from '../lib/storeys';
import { entrancePlanOutline, ENTRANCE_WALL_ID } from '../lib/street';
import { planWallHeight } from '../lib/wall-edit';
import { smallText } from '../plotcraft/type-floor';
import { SliderRow } from './slider-row';

/**
 * A selected partition's height (#1178): Full, or Half at a chosen top. In
 * the wall popover under Demolish. A height that would leave a door, window
 * or hung decor on the wall rising above it is refused with the reason; the
 * reducer runs the same rule (`planWallHeight`).
 */
export function WallHeightRow({ wallId }: { wallId: string }): JSX.Element | null {
  const { layout, activeFloor: floor, activeFloorIndex, actions, playCue } = useRoomEditor();
  const t = useT();
  const unit = useLengthUnit();
  const labelId = useId();
  const wall = floor.interiorWalls?.find((each) => each.id === wallId);
  // The porch's back wall belongs to the entrance and stays full.
  if (!wall || wallId === ENTRANCE_WALL_ID) return null;

  const setHeight = (height: number | null) => {
    const plan = planWallHeight(floor, wallId, height, {
      roomWidth: layout.width,
      roomDepth: layout.height,
      cutout: layout.cutout,
      porch: entrancePlanOutline(layout, activeFloorIndex),
    });
    if (!plan) return;
    if ('refusal' in plan) {
      notifyRefusedOnce(plan.refusal, playCue);
      return;
    }
    actions.setInteriorWallHeight(wallId, height);
  };

  // A height at or over the storey's partitions builds full, so it reads Full;
  // the slider stops below them (#1178).
  const half = isHalfWallOn(wall, floor);
  const max = halfWallMaxFor(interiorWallHeight(floor));
  const value = Math.min(max, half && wall.height !== undefined ? wall.height : HALF_WALL_DEFAULT_HEIGHT);
  const options = [
    { id: 'full', label: t('halfWalls.full'), height: null },
    { id: 'half', label: t('halfWalls.half'), height: value },
  ] as const;

  return (
    <>
      <p id={labelId} className="pc-hud-header" style={{ fontSize: smallText(9), opacity: 0.9, marginTop: 6, marginBottom: 4, paddingLeft: 2 }}>
        {t('halfWalls.title')}
      </p>
      <div role="radiogroup" aria-labelledby={labelId} className="pc-glass--inset pc-paint-row" style={{ display: 'flex', gap: 3 }}>
        {options.map((option, index) => {
          const active = (index === 1) === half;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                if (!active) setHeight(option.height);
              }}
              onKeyDown={(event) =>
                onRovingKeyDown(event, (next) => {
                  const landed = options[next];
                  if (landed && next !== index) setHeight(landed.height);
                })
              }
              className={`pc-tile${active ? ' pc-tile--active' : ''}`}
              style={{
                flex: 1,
                minHeight: 22,
                borderRadius: 6,
                fontFamily: 'var(--pc-font-display)',
                fontWeight: 800,
                fontSize: smallText(9),
                letterSpacing: 'var(--pc-tr-caps)',
                textTransform: 'uppercase',
              }}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {half && (
        <div style={{ marginTop: 6, paddingLeft: 2 }}>
          <SliderRow
            label={t('halfWalls.top')}
            min={HALF_WALL_MIN_HEIGHT}
            max={max}
            step={lengthSliderStep(HALF_WALL_STEP, unit)}
            value={value}
            format={(value) => formatMetres(value, 2, unit)}
            onChange={(value) => setHeight(value)}
          />
        </div>
      )}
    </>
  );
}
