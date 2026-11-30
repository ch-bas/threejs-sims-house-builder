import { describe, expect, it } from 'vitest';
import { makeLayout } from './__testfixtures__/fixtures';
import { SHARE_LINK_FIXTURE_ORIGIN, SHARE_LINK_FIXTURES } from './__testfixtures__/share-links';
import { parseStoredLayout } from './schema';
import { decodeShareUrl, encodeShareUrl, readShareHash } from './share';
import type { DailyResult } from './career/daily-result';

// The daily brief's result in share links (#1027). Old links must decode
// exactly as they did before it existed; the result is the four fields only.

const PREFIX = '#layout=';
const RESULT: DailyResult = { date: '2026-11-29', stars: 3, score: 87, leftover: 1250 };

function hashOf(url: string): string {
  return url.slice(url.indexOf(PREFIX));
}

/** The JSON inside a v2 hash. */
async function payloadOf(hash: string): Promise<unknown> {
  const encoded = hash.slice(PREFIX.length + 2).replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(encoded + '==='.slice((encoded.length + 3) % 4)), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text()) as unknown;
}

/** A v2 hash of any JSON, as the encoder writes it. */
async function v2HashOf(value: unknown): Promise<string> {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `${PREFIX}2.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

describe('links made before the daily result decode exactly as before (#1027)', () => {
  for (const [name, fixture] of Object.entries(SHARE_LINK_FIXTURES)) {
    it(`${name}: the same layout, and no daily result`, async () => {
      const result = await readShareHash(fixture.hash);
      expect(result).toEqual({ ok: true, layout: fixture.decoded });
      expect(result.ok && 'daily' in result).toBe(false);
      expect(await decodeShareUrl(fixture.hash)).toEqual(fixture.decoded);
    });
  }

  it('a link without a result is byte-for-byte the link the encoder made before', async () => {
    const plain = SHARE_LINK_FIXTURES.v2Plain!;
    const layout = makeLayout({ id: 'house-plain' });
    expect(hashOf((await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN)).url)).toBe(plain.hash);
    expect(hashOf((await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN, {})).url)).toBe(plain.hash);
  });
});

describe('the daily result rides in the link (#1027)', () => {
  it('round-trips the result beside the house', async () => {
    const layout = makeLayout({ id: 'house-daily', name: 'Daily house' });
    const { url } = await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN, { daily: RESULT });
    const result = await readShareHash(hashOf(url));
    expect(result).toEqual({ ok: true, layout, daily: RESULT });
  });

  it('the house decodes the same with or without the result', async () => {
    const layout = makeLayout({ id: 'house-daily' });
    const plain = await readShareHash(hashOf((await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN)).url));
    const daily = await readShareHash(hashOf((await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN, { daily: RESULT })).url));
    expect(plain.ok && daily.ok && daily.layout).toEqual(plain.ok && plain.layout);
  });

  it('writes only the four fields, whatever the caller hands over', async () => {
    const extra = { ...RESULT, findings: ['secret'], layout: { huge: true } } as DailyResult;
    const { url } = await encodeShareUrl(makeLayout(), SHARE_LINK_FIXTURE_ORIGIN, { daily: extra });
    const payload = (await payloadOf(hashOf(url))) as Record<string, unknown>;
    expect(payload.dailyResult).toEqual(RESULT);
    expect(Object.keys(payload.dailyResult as object)).toEqual(['date', 'stars', 'score', 'leftover']);
  });

  it('leaves an invalid result out of the link', async () => {
    const bad = { ...RESULT, stars: 5 } as unknown as DailyResult;
    const { url } = await encodeShareUrl(makeLayout(), SHARE_LINK_FIXTURE_ORIGIN, { daily: bad });
    const payload = (await payloadOf(hashOf(url))) as Record<string, unknown>;
    expect('dailyResult' in payload).toBe(false);
  });

  it('adds well under a hundred characters', async () => {
    const layout = makeLayout();
    const plain = (await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN)).url;
    const daily = (await encodeShareUrl(layout, SHARE_LINK_FIXTURE_ORIGIN, { daily: RESULT })).url;
    expect(daily.length - plain.length).toBeLessThan(100);
  });

  it('a forged or broken result is dropped, and the house still opens', async () => {
    const layout = makeLayout({ id: 'house-forged' });
    for (const forged of [
      { ...RESULT, score: 101 },
      { ...RESULT, stars: 0 },
      { ...RESULT, leftover: -5 },
      { ...RESULT, date: '2026-02-30' },
      { ...RESULT, note: 'hi' },
      { date: RESULT.date, stars: 3, score: 87 },
      'three stars',
      null,
    ]) {
      const result = await readShareHash(await v2HashOf({ ...layout, dailyResult: forged }));
      expect(result).toEqual({ ok: true, layout });
    }
  });

  it('a house never keeps the result: the schema drops it, as an older build does', () => {
    const layout = makeLayout({ id: 'house-kept' });
    expect(parseStoredLayout({ ...layout, dailyResult: RESULT })).toEqual(layout);
  });
});
