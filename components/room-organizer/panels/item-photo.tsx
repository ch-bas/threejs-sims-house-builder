'use client';

import { useId } from 'react';
import { useRoomEditor } from '../contexts';
import { useExploring } from '../hooks/use-exploring';
import { useT } from '../hooks/use-t';
import { itemPhotoRef } from '../lib/user-images';
import { MissingImageNote, PICKER_BUTTON_STYLE, UserImagePicker, useUserImageMissing } from './user-image-picker';
import type { FurnitureItem } from '../lib/types';

/**
 * The player's own photo on a frame, a TV or a rug (#1111), in the item's
 * popover; loaded with `import()` the first time one is selected. A photo
 * isn't geometry, so a lock doesn't stop it.
 */
export function ItemPhoto({ item }: { item: FurnitureItem }): JSX.Element {
  const t = useT();
  const { actions } = useRoomEditor();
  const exploring = useExploring();
  const headingId = useId();
  const ref = itemPhotoRef(item);
  const has = ref !== null;
  const missing = useUserImageMissing(ref);
  return (
    <div role="group" aria-labelledby={headingId} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div id={headingId} className="pc-hud-header" style={{ fontSize: 10, opacity: 0.85 }}>
        {t('photos.title')}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <UserImagePicker label={has ? t('photos.change') : t('photos.choose')} onPicked={(picked, _aspect, floorId) => actions.setItemPhoto(item.id, picked, floorId)} />
        {has && (
          <button type="button" className="pc-tile" disabled={exploring} style={PICKER_BUTTON_STYLE} onClick={() => actions.setItemPhoto(item.id, null)}>
            {t('photos.remove')}
          </button>
        )}
      </div>
      {missing && <MissingImageNote />}
      {has && (
        <div className="pc-blurb" style={{ fontSize: 11 }}>
          {t('photos.shareNote')}
        </div>
      )}
    </div>
  );
}
