// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { backupNamesPlanImages, createBackup, inlineBackupPlanImages } from './backup';
import { createMemoryPlanImageBackend, hashPlanImage } from './plan-image-store';
import { keepUserImage, setUserImageBackendForTests } from './user-image-store';

const PHOTO = `data:image/jpeg;base64,${'P'.repeat(400)}`;

describe('backups carry the player’s images (#1111)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    setUserImageBackendForTests(null);
    window.localStorage.clear();
  });

  it('carries every image a house names, and counts only when it has them all', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    const ref = (await keepUserImage(PHOTO))!.ref;
    // More than any per-file count cap: a backup carries them all.
    const frames = await Promise.all(
      Array.from({ length: 70 }, async (_, i) => {
        const kept = (await keepUserImage(`data:image/png;base64,QQ${i}`))!;
        return makeItem({ id: `frame-${i}`, type: 'painting', photoRef: kept.ref });
      })
    );
    const house = makeLayout({ floors: [makeFloor({ items: frames, wallImage: { ref, w: 1, h: 1 } })] });
    const asStored = createBackup(house);
    expect(backupNamesPlanImages(asStored)).toBe(true);
    const whole = await inlineBackupPlanImages(asStored);
    expect(whole.planImages?.[ref]).toBe(PHOTO);
    expect(Object.keys(whole.planImages ?? {})).toHaveLength(71);
    expect(backupNamesPlanImages(whole)).toBe(false);
  });

  it('does not count a backup missing an image it names', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    const ref = (await hashPlanImage(PHOTO))!;
    const house = makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'frame', type: 'painting', photoRef: ref })] })] });
    const bundle = await inlineBackupPlanImages(createBackup(house));
    expect(bundle.planImages?.[ref]).toBeUndefined();
    expect(backupNamesPlanImages(bundle)).toBe(true);
  });
});
