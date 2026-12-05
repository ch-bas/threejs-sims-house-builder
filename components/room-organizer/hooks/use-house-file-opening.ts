'use client';

import { notifyRefused } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { notWhileExploring } from './use-exploring';
import { useFileDrop, useLaunchedFiles } from './use-file-drop';
import type { SoundCue } from '../lib/sounds';

export interface HouseFileLocks {
  touring: boolean;
  exploring: boolean;
  photoActive: boolean;
}

/** Why a house file can't open now, the first that applies, or null (#934). */
export function houseFileLock({ touring, exploring, photoActive }: HouseFileLocks): string | null {
  return touring
    ? t('refusals.notWhileTouring')
    : exploring
      ? notWhileExploring()
      : photoActive
        ? t('panelsB.fileInPhotoMode')
        : null;
}

export interface UseHouseFileOpeningOptions extends HouseFileLocks {
  /** The JSON import (`handleImport`), stable. */
  openHouse: (file: File) => Promise<boolean>;
  playCue: (cue: SoundCue) => void;
}

/**
 * A house file dropped anywhere on the page opens like Import (#934), and so
 * does a .json file the installed app is opened with; refused with a reason
 * in a tour, EXPLORE or photo mode.
 */
export function useHouseFileOpening({ openHouse, playCue, ...locks }: UseHouseFileOpeningOptions): { dragging: boolean; blockedReason: string | null } {
  const fileOpening = { lockedReason: houseFileLock(locks), openHouse, refuse: (message: string) => notifyRefused(message, playCue) };
  const drop = useFileDrop(fileOpening);
  useLaunchedFiles(fileOpening);
  return drop;
}
