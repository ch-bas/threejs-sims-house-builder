// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { t } from '../lib/i18n';
import { notWhileExploring } from './use-exploring';
import { houseFileLock, useHouseFileOpening } from './use-house-file-opening';
import type { UseFileDropParams } from './use-file-drop';

const seen = vi.hoisted(() => ({ drop: null as unknown, launched: null as unknown }));

vi.mock('./use-file-drop', () => ({
  useFileDrop: (params: unknown) => {
    seen.drop = params;
    return { dragging: false, blockedReason: null };
  },
  useLaunchedFiles: (params: unknown) => {
    seen.launched = params;
  },
}));

describe('houseFileLock', () => {
  it('names the first lock that applies: the tour, then EXPLORE, then photo mode', () => {
    expect(houseFileLock({ touring: true, exploring: true, photoActive: true })).toBe(t('refusals.notWhileTouring'));
    expect(houseFileLock({ touring: false, exploring: true, photoActive: true })).toBe(notWhileExploring());
    expect(houseFileLock({ touring: false, exploring: false, photoActive: true })).toBe(t('panelsB.fileInPhotoMode'));
    expect(houseFileLock({ touring: false, exploring: false, photoActive: false })).toBeNull();
  });
});

describe('useHouseFileOpening', () => {
  it('gives the page drop and the launch queue the same lock, house opener and refusal with its cue', () => {
    const openHouse = vi.fn(async () => true);
    const playCue = vi.fn();
    renderHook(() => useHouseFileOpening({ touring: false, exploring: true, photoActive: false, openHouse, playCue }));
    const drop = seen.drop as UseFileDropParams;
    const launched = seen.launched as UseFileDropParams;
    expect(drop.lockedReason).toBe(notWhileExploring());
    expect(launched.lockedReason).toBe(drop.lockedReason);
    expect(drop.openHouse).toBe(openHouse);
    drop.refuse('Not now');
    expect(playCue).toHaveBeenCalledWith('refused');
  });
});
