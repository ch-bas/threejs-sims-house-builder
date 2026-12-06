'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useEditorViewStore } from '../contexts/editor-view-context';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { notify } from '../lib/editor-notices';
import { importUserImageFile, readUserImage } from '../lib/user-image-store';
import { subscribeUserImageStored } from '../lib/user-images';
import { retryUserImage, subscribeUserImages, userImagesVersion } from '../three/user-image-textures';

/** A small button in the panels' tile style. */
export const PICKER_BUTTON_STYLE = {
  flex: '1 1 auto',
  minHeight: 30,
  borderRadius: 8,
  padding: '4px 8px',
  fontSize: 12,
  fontWeight: 600,
} as const;

let storedTick = 0;
subscribeUserImageStored(() => {
  storedTick += 1;
});

/**
 * Whether the image `ref` names can't be had on this device (a house from
 * another browser, a cleared store): checked again whenever an image is
 * kept or loads. False while unknown.
 */
export function useUserImageMissing(ref: string | null | undefined): boolean {
  const loaded = useSyncExternalStore(subscribeUserImages, userImagesVersion, userImagesVersion);
  const stored = useSyncExternalStore(subscribeUserImageStored, () => storedTick, () => storedTick);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let live = true;
    if (!ref) {
      setMissing(false);
      return;
    }
    void readUserImage(ref).then((image) => {
      if (live) setMissing(image === null);
    });
    return () => {
      live = false;
    };
  }, [ref, loaded, stored]);
  return missing;
}

/** The note under a photo or a finish whose image isn't here. */
export function MissingImageNote(): JSX.Element {
  const t = useT();
  return (
    <div className="pc-blurb" role="status" style={{ fontSize: 11 }}>
      {t('photos.missing')}
    </div>
  );
}

/**
 * The player's own image (#1111): a button that opens the file picker, and
 * `onPicked(ref)` once the image is shrunk and kept. A refusal says why; an
 * image this browser couldn't store says it shows for this visit only.
 * Nothing in EXPLORE, which never edits the house. Reading the image takes
 * a while: if EXPLORE began, another house opened or another storey is
 * active by then, the image isn't used (`onPicked` gets the storey it was
 * picked on, for the action to check again).
 */
export function UserImagePicker({
  label,
  onPicked,
}: {
  label: string;
  /** `aspect` is the image's height over its width. */
  onPicked(ref: string, aspect: number, floorId: string): void;
}): JSX.Element {
  const t = useT();
  const refuse = useRefusal();
  const exploring = useExploring();
  const view = useEditorViewStore();
  const notWhileExploring = useNotWhileExploring();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const read = async (file: File): Promise<void> => {
    const where = (): string => {
      const { layout, activeFloorIndex } = layoutStore.getState();
      return `${layout.id ?? ''}\n${layout.floors[activeFloorIndex]?.id ?? ''}`;
    };
    const before = where();
    setBusy(true);
    const result = await importUserImageFile(file);
    setBusy(false);
    if (typeof result === 'string') {
      refuse(t(result === 'not-image' ? 'photos.notImage' : result === 'too-large' ? 'photos.tooLarge' : 'photos.unreadable'));
      return;
    }
    retryUserImage(result.ref);
    // The house after the wait, not when it was asked.
    if (view.getState().gameMode === 'live' || where() !== before) {
      refuse(t('photos.houseChanged'));
      return;
    }
    const { layout, activeFloorIndex } = layoutStore.getState();
    onPicked(result.ref, result.aspect, layout.floors[activeFloorIndex]?.id ?? '');
    if (!result.stored) notify(t('photos.sessionOnly'), 'info');
  };

  return (
    <>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          // The same file again must still fire a change.
          event.currentTarget.value = '';
          if (file) void read(file);
        }}
      />
      <button
        type="button"
        className="pc-tile"
        disabled={busy || exploring}
        {...(exploring ? { title: notWhileExploring } : {})}
        aria-busy={busy}
        style={PICKER_BUTTON_STYLE}
        onClick={() => input.current?.click()}
      >
        {busy ? t('photos.working') : label}
      </button>
    </>
  );
}
