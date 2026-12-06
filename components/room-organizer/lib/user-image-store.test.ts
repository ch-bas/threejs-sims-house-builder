import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryPlanImageBackend, hashPlanImage } from './plan-image-store';
import {
  MAX_USER_IMAGE_FILE_BYTES,
  adoptUserImages,
  fitWithin,
  importUserImageFile,
  keepUserImage,
  readUserImage,
  setUserImageBackendForTests,
  userImagesFor,
} from './user-image-store';

const IMAGE = 'data:image/jpeg;base64,/9j/AAAA';
const OTHER = 'data:image/png;base64,iVBORw0KGgo=';

afterEach(() => setUserImageBackendForTests(null));

describe('user image store (#1111)', () => {
  it('fits an image within an edge, never scaling up', () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(300, 600, 1280)).toEqual({ width: 300, height: 600 });
    expect(fitWithin(1, 5000, 512)).toEqual({ width: 1, height: 512 });
  });

  it('keeps an image under the hash of its data URL, in the store and the session', async () => {
    const records = new Map<string, string>();
    setUserImageBackendForTests(createMemoryPlanImageBackend(records));
    const kept = await keepUserImage(IMAGE);
    expect(kept).toEqual({ ref: await hashPlanImage(IMAGE), stored: true });
    expect(records.get(kept!.ref)).toBe(IMAGE);
    expect(await readUserImage(kept!.ref)).toBe(IMAGE);
  });

  it('keeps an image for the session when there is no store', async () => {
    setUserImageBackendForTests(null);
    const kept = await keepUserImage(IMAGE);
    expect(kept?.stored).toBe(false);
    expect(await readUserImage(kept!.ref)).toBe(IMAGE);
  });

  it('refuses what is not an image', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    expect(await keepUserImage('data:text/html;base64,PGI+')).toBeNull();
    expect(await readUserImage('not-a-ref')).toBeNull();
  });

  it('never reads back a record that does not hash to its ref', async () => {
    const ref = (await hashPlanImage(IMAGE))!;
    setUserImageBackendForTests(createMemoryPlanImageBackend(new Map([[ref, OTHER]])));
    expect(await readUserImage(ref)).toBeNull();
  });

  it('carries images in a file and puts back only those that match their ref', async () => {
    const records = new Map<string, string>();
    setUserImageBackendForTests(createMemoryPlanImageBackend(records));
    const ref = (await keepUserImage(IMAGE))!.ref;
    const otherRef = (await hashPlanImage(OTHER))!;
    const carried = await userImagesFor([ref, otherRef]);
    expect(carried).toEqual({ images: { [ref]: IMAGE }, missing: [otherRef] });

    const fresh = new Map<string, string>();
    setUserImageBackendForTests(createMemoryPlanImageBackend(fresh));
    expect(await adoptUserImages({ ...carried.images, [otherRef]: IMAGE, junk: 3 })).toEqual({ stored: 1, sessionOnly: 0, refused: 2 });
    expect(fresh.get(ref)).toBe(IMAGE);
    expect(fresh.has(otherRef)).toBe(false);
    expect(await adoptUserImages('nope')).toEqual({ stored: 0, sessionOnly: 0, refused: 0 });
    // No store: kept for the session, and said so.
    setUserImageBackendForTests(null);
    expect(await adoptUserImages({ [ref]: IMAGE })).toEqual({ stored: 0, sessionOnly: 1, refused: 0 });
  });

  it('caps the images one file carries in all, and names those left out', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    const first = (await keepUserImage(IMAGE))!.ref;
    const second = (await keepUserImage(OTHER))!.ref;
    expect(await userImagesFor([first, second], IMAGE.length)).toEqual({ images: { [first]: IMAGE }, missing: [second] });
    // No cap on their number.
    const many = await Promise.all(Array.from({ length: 70 }, (_, i) => keepUserImage(`data:image/png;base64,AAAA${i}`)));
    const all = await userImagesFor(many.map((kept) => kept!.ref));
    expect(Object.keys(all.images)).toHaveLength(70);
  });

  it('refuses a picked file past 25 MB without reading it, and one that is not an image', async () => {
    const huge = { type: 'image/jpeg', size: MAX_USER_IMAGE_FILE_BYTES + 1 } as unknown as File;
    expect(await importUserImageFile(huge)).toBe('too-large');
    expect(await importUserImageFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBe('not-image');
  });
});
