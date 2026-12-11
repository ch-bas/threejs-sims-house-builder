import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { decodeShareUrl, encodeShareUrl } from './share';

const REF = `sha256-${'a'.repeat(64)}`;
const ORIGIN = 'https://example.test/app/';

describe('a share link and a placed piece’s model (#1179)', () => {
  it('is carried by a share link, so the piece is its box where the model is not', async () => {
    const layout = makeLayout({ name: 'With a model', floors: [makeFloor({ items: [makeItem({ id: 'model', type: 'custom-box', customShape: 'box', position: { x: 1, z: 1 }, modelRef: REF })] })] });
    const { url } = await encodeShareUrl(layout, ORIGIN);
    const decoded = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(decoded?.floors[0]?.items[0]?.modelRef).toBe(REF);
  });
});
