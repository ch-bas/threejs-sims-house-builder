'use client';

import { useId, useRef, useState } from 'react';
import { useExploring, useNotWhileExploring } from '../hooks/use-exploring';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { notify } from '../lib/editor-notices';
import { importUserImageFile } from '../lib/user-image-store';
import { retryUserImage } from '../three/user-image-textures';

/** A small button in the panels' tile style. */
export const PICKER_BUTTON_STYLE = {
  flex: '1 1 auto',
  minHeight: 30,
  borderRadius: 8,
  padding: '4px 8px',
  fontSize: 12,
  fontWeight: 600,
} as const;

/**
 * The player's own image (#1111): a button that opens the file picker, and
 * `onPicked(ref)` once the image is shrunk and kept. A refusal says why; an
 * image this browser couldn't store says it shows for this visit only.
 * Nothing in EXPLORE, which never edits the house.
 */
export function UserImagePicker({
  label,
  onPicked,
}: {
  label: string;
  /** `aspect` is the image's height over its width. */
  onPicked(ref: string, aspect: number): void;
}): JSX.Element {
  const t = useT();
  const refuse = useRefusal();
  const exploring = useExploring();
  const notWhileExploring = useNotWhileExploring();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const read = async (file: File): Promise<void> => {
    setBusy(true);
    const result = await importUserImageFile(file);
    setBusy(false);
    if (typeof result === 'string') {
      refuse(t(result === 'not-image' ? 'photos.notImage' : 'photos.unreadable'));
      return;
    }
    retryUserImage(result.ref);
    onPicked(result.ref, result.aspect);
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
