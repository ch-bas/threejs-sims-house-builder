'use client';

import { useEffect, useId, useState } from 'react';
import { useLengthUnit, useRoomEditor } from '../contexts';
import { useExploring } from '../hooks/use-exploring';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { formatMetres, formatSize, lengthInputValue, parseLength } from '../lib/format';
import { MAX_TILE_SIZE, MIN_TILE_SIZE, clampTileSize } from '../lib/user-images';
import { smallText } from '../plotcraft/type-floor';
import { MissingImageNote, PICKER_BUTTON_STYLE, UserImagePicker, useUserImageMissing } from './user-image-picker';
import type { SurfaceImage } from '../lib/types';
import type { WallSide } from '../lib/wall-sides';

/** A new finish's first tile: 60 cm across, as tall as the image keeps it. */
const FIRST_TILE = 0.6;

/** What the paint panel has selected: the storey's floor, its outer walls, or one partition (one face or both). */
export type SurfaceImageTarget = { kind: 'floor' } | { kind: 'walls' } | { kind: 'partition'; id: string; side?: WallSide | undefined };

/**
 * The player's own image as a floor or wall finish (#1111), in the paint
 * panel under the patterns; loaded with `import()` when the panel opens.
 * The tile's real size is typed in the viewer's unit (`parseLength`), so a
 * 60 × 60 cm tile repeats at that size in 3D. The plan keeps drawing the
 * colour, as it does for every pattern.
 */
export function SurfaceImageRow({ target }: { target: SurfaceImageTarget }): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const refuse = useRefusal();
  const exploring = useExploring();
  const { activeFloor: floor, actions } = useRoomEditor();
  const id = useId();

  const partition = target.kind === 'partition' ? floor.interiorWalls?.find((wall) => wall.id === target.id) : undefined;
  const current: SurfaceImage | undefined =
    target.kind === 'floor'
      ? floor.floorImage
      : target.kind === 'walls'
        ? floor.wallImage
        : target.side === 'b'
          ? partition?.imageB
          : partition?.image;

  const missing = useUserImageMissing(current?.ref);

  const apply = (image: SurfaceImage | null, floorId: string = floor.id): void => {
    if (target.kind === 'partition') actions.setInteriorWallImage(target.id, image, target.side, floorId);
    else actions.setSurfaceImage(target.kind, image, floorId);
  };

  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  useEffect(() => {
    setWidth(current ? lengthInputValue(current.w, unit) : '');
    setHeight(current ? lengthInputValue(current.h, unit) : '');
  }, [current, unit]);

  const commit = (text: string, field: 'w' | 'h'): void => {
    if (!current) return;
    const shown = lengthInputValue(current[field], unit);
    if (text.trim() === shown) return;
    const parsed = parseLength(text, unit);
    const size = parsed === null ? null : clampTileSize(parsed);
    if (parsed === null || size === null || size !== parsed) {
      refuse(t('photos.tileRange', { min: formatMetres(MIN_TILE_SIZE, 2, unit), max: formatMetres(MAX_TILE_SIZE, 0, unit) }));
      (field === 'w' ? setWidth : setHeight)(shown);
      return;
    }
    apply({ ...current, [field]: size });
  };

  const sizeInput = (field: 'w' | 'h', value: string, set: (text: string) => void): JSX.Element => (
    <input
      id={`${id}-${field}`}
      type="text"
      inputMode="decimal"
      aria-label={t(field === 'w' ? 'photos.tileWidth' : 'photos.tileHeight')}
      disabled={exploring}
      value={value}
      onChange={(event) => set(event.currentTarget.value)}
      onBlur={(event) => commit(event.currentTarget.value, field)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.repeat) commit(event.currentTarget.value, field);
      }}
      style={{ width: 0, flex: '1 1 0', minWidth: 0, height: 28, fontSize: 12, padding: '2px 6px', color: 'inherit', background: 'transparent', border: '1px solid currentColor', borderRadius: 6 }}
    />
  );

  return (
    <div role="group" aria-labelledby={`${id}-label`} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
      <p id={`${id}-label`} className="pc-hud-header" style={{ fontSize: smallText(9), opacity: 0.9, margin: '0 0 0 2px' }}>
        {t(target.kind === 'floor' ? 'photos.floorImage' : 'photos.wallImage')}
      </p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <UserImagePicker
          label={current ? t('photos.changeImage') : t('photos.chooseImage')}
          // A new image keeps the tile's width and takes its own shape.
          onPicked={(ref, aspect, floorId) => {
            const w = current?.w ?? FIRST_TILE;
            apply({ ref, w, h: clampTileSize(w * aspect) ?? w }, floorId);
          }}
        />
        {current && (
          <button type="button" className="pc-tile" disabled={exploring} style={PICKER_BUTTON_STYLE} onClick={() => apply(null)}>
            {t('photos.removeImage')}
          </button>
        )}
      </div>
      {missing && <MissingImageNote />}
      {target.kind === 'walls' && (
        <div className="pc-blurb" style={{ fontSize: 11 }}>
          {t('photos.wallsNote')}
        </div>
      )}
      {current && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            {sizeInput('w', width, setWidth)}
            <span aria-hidden="true">×</span>
            {sizeInput('h', height, setHeight)}
          </div>
          <div className="pc-blurb" style={{ fontSize: 11 }}>
            {t('photos.tileHint', { example: formatSize(0.6, 0.6, 2, unit) })}
          </div>
        </>
      )}
    </div>
  );
}
