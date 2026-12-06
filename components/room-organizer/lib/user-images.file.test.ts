import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { createMemoryPlanImageBackend } from './plan-image-store';
import { MAX_LAYOUT_JSON_BYTES } from './schema';
import { keepUserImage, readUserImage, setUserImageBackendForTests } from './user-image-store';
import { USER_IMAGES_KEY } from './user-images';

const written: { name: string; text: string }[] = [];
vi.mock('./plan-export/download', async (actual) => ({
  ...(await actual<typeof import('./plan-export/download')>()),
  downloadTextFile: (name: string, _type: string, text: string) => {
    written.push({ name, text });
  },
}));
const notices: string[] = [];
vi.mock('./editor-notices', async (actual) => ({
  ...(await actual<typeof import('./editor-notices')>()),
  notify: (message: string) => {
    notices.push(message);
  },
}));

const { MAX_HOUSE_FILE_BYTES, downloadLayoutAsJson, readHouseFile, readLayoutFromFile } = await import('./file-io');

const IMAGE = 'data:image/jpeg;base64,/9j/AAAA';

afterEach(() => {
  setUserImageBackendForTests(null);
  written.length = 0;
  notices.length = 0;
});

const asFile = (text: string): File => new File([text], 'house.json', { type: 'application/json' });

async function exported(): Promise<string> {
  await vi.waitFor(() => expect(written).toHaveLength(1));
  return written[0]!.text;
}

describe('a house file with the player’s images (#1111)', () => {
  it('round-trips: the export carries the images, the import gives them back for the store', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    const ref = (await keepUserImage(IMAGE))!.ref;
    const house = makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'frame', type: 'painting', photoRef: ref })], floorImage: { ref, w: 0.5, h: 0.5 } })] });
    downloadLayoutAsJson(house);
    const text = await exported();
    expect(JSON.parse(text)[USER_IMAGES_KEY]).toEqual({ [ref]: IMAGE });
    expect(notices).toEqual([]);

    // Another browser: nothing stored, and nothing kept until the caller says so.
    const fresh = new Map<string, string>();
    setUserImageBackendForTests(createMemoryPlanImageBackend(fresh));
    const read = await readHouseFile(asFile(text));
    expect(read.layout.floors[0]!.items[0]!.photoRef).toBe(ref);
    expect(read.layout.floors[0]!.floorImage).toEqual({ ref, w: 0.5, h: 0.5 });
    expect(read.images).toEqual({ [ref]: IMAGE });
    expect(fresh.size).toBe(0);
    expect(await readUserImage(ref)).toBeNull();
  });

  it('says so when an image the house names could not be put in the file', async () => {
    setUserImageBackendForTests(createMemoryPlanImageBackend());
    const house = makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'frame', type: 'painting', photoRef: `sha256-${'d'.repeat(64)}` })] })] });
    downloadLayoutAsJson(house);
    expect(JSON.parse(await exported())[USER_IMAGES_KEY]).toBeUndefined();
    expect(notices).toHaveLength(1);
  });

  it('opens a file past the layout cap when only its images take the room', async () => {
    const house = makeLayout({ name: 'Big pictures' });
    const images = { [`sha256-${'e'.repeat(64)}`]: `data:image/jpeg;base64,${'A'.repeat(MAX_LAYOUT_JSON_BYTES)}` };
    const text = JSON.stringify({ ...house, [USER_IMAGES_KEY]: images });
    expect(text.length).toBeGreaterThan(MAX_LAYOUT_JSON_BYTES);
    const read = await readHouseFile(asFile(text));
    expect(read.layout.name).toBe('Big pictures');
    expect(read.images).toEqual(images);
  });

  it('still holds the house part to the layout cap', async () => {
    const house = makeLayout({ name: 'x'.repeat(MAX_LAYOUT_JSON_BYTES) });
    await expect(readHouseFile(asFile(JSON.stringify({ ...house, [USER_IMAGES_KEY]: {} })))).rejects.toThrow(/far larger than any house layout/);
    // A file without images keeps the old rule.
    await expect(readLayoutFromFile(asFile(JSON.stringify(house)))).rejects.toThrow(/far larger than any house layout/);
  });

  it('refuses a file past both caps without reading it', async () => {
    const text = vi.fn(() => Promise.resolve('{}'));
    await expect(readHouseFile({ size: MAX_HOUSE_FILE_BYTES + 1, text } as unknown as File)).rejects.toThrow(/far larger/);
    expect(text).not.toHaveBeenCalled();
  });
});
