import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryPlanImageBackend, hashPlanImage } from './plan-image-store';
import { adoptUserImages, fitWithin, keepUserImage, readUserImage, setUserImageBackendForTests, userImagesFor } from './user-image-store';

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
    expect(carried).toEqual({ [ref]: IMAGE });

    const fresh = new Map<string, string>();
    setUserImageBackendForTests(createMemoryPlanImageBackend(fresh));
    expect(await adoptUserImages({ ...carried, [otherRef]: IMAGE, junk: 3 })).toBe(1);
    expect(fresh.get(ref)).toBe(IMAGE);
    expect(fresh.has(otherRef)).toBe(false);
    expect(await adoptUserImages('nope')).toBe(0);
  });
});
