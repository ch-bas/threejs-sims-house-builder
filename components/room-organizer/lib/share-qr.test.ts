import { describe, expect, it } from 'vitest';
import { arRequested } from './ar-handoff';
import { ROOM_TEMPLATES } from './constants';
import { parseStoredLayout } from './schema';
import { readShareHash } from './share';
import { QR_QUIET_ZONE, shareQrView } from './share-qr';
import type { RoomLayout } from './types';

const ORIGIN = 'https://example.com/house/';

function house(): RoomLayout {
  const layout = parseStoredLayout(JSON.parse(JSON.stringify({ ...ROOM_TEMPLATES.bedroom, name: 'Test' })));
  if (!layout) throw new Error('template did not parse');
  return layout;
}

describe('shareQrView', () => {
  it('draws the share link that opens the house', async () => {
    const view = await shareQrView(house(), ORIGIN, 'share');
    if (view.kind !== 'code') throw new Error(view.kind);
    expect(view.url.startsWith(`${ORIGIN}#layout=`)).toBe(true);
    const opened = await readShareHash(new URL(view.url).hash);
    expect(opened.ok).toBe(true);
    expect(view.path.length).toBeGreaterThan(0);
    // An odd side of 17 + 4v modules, plus the quiet zone both sides.
    expect((view.modules - 2 * QR_QUIET_ZONE - 17) % 4).toBe(0);
  });

  it('adds the AR flag for the hand-off, and the hash still opens the house', async () => {
    const view = await shareQrView(house(), ORIGIN, 'ar');
    if (view.kind !== 'code') throw new Error(view.kind);
    const url = new URL(view.url);
    expect(arRequested(url.search)).toBe(true);
    expect((await readShareHash(url.hash)).ok).toBe(true);
  });

  it('says the link is too long for a code instead of drawing one', async () => {
    const big = house();
    const floor = big.floors[0]!;
    // Scattered positions barely compress: the link outgrows a code long before a link.
    let seed = 12345;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const items = Array.from({ length: 200 }, (_, i) => ({ ...floor.items[0]!, id: `item-${i}`, x: next() * 3, z: next() * 3 }));
    const layout: RoomLayout = { ...big, floors: [{ ...floor, items }] };
    const view = await shareQrView(layout, ORIGIN, 'share');
    expect(view).toMatchObject({ kind: 'too-long', max: 2953 });
    if (view.kind === 'too-long') expect(view.length).toBeGreaterThan(2953);
  });
});
