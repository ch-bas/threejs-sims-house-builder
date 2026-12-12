// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { writeBlueprint } from './blueprint';
import { setLanguage } from './i18n';

// jsdom has no 2D canvas: the sheet's text is what is checked here.
vi.mock('../canvas-2d/render', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../canvas-2d/render')>();
  return { ...actual, ensureFloorPlanImageDecoded: () => Promise.resolve(), render2DTopDown: () => undefined };
});

function fixture() {
  const floor = makeFloor({
    id: 'g',
    name: 'Ground floor',
    items: [
      makeItem({ id: 'chair-1', name: 'Chair', category: 'seating', position: { x: 1, z: 1 }, price: 120 }),
      makeItem({ id: 'sofa-1', type: 'sofa', name: 'Sofa', category: 'seating', icon: '🛋', width: 2, depth: 0.9, position: { x: -2, z: 0 }, price: 1450 }),
      makeItem({ id: 'far-1', name: 'Chair', position: { x: 60, z: 60 } }),
    ],
    zones: [{ id: 'z1', name: 'Bed & Bath', color: '#3b82f6', x: -4, z: -4, w: 3, d: 2 }],
  });
  return { layout: makeLayout({ name: 'Test house', floors: [floor] }), floor };
}

async function sheet(): Promise<string> {
  let html = '';
  const popup = {
    document: { write: (text: string) => (html += text), close: () => undefined, readyState: 'loading' },
    addEventListener: () => undefined,
    close: () => undefined,
  };
  const { layout, floor } = fixture();
  await writeBlueprint(popup as unknown as Window, layout, floor);
  return html;
}

const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

describe('the blueprint and the language (#1047)', () => {
  // The German and Turkish dictionaries load on demand: once, up front.
  beforeAll(async () => {
    await setLanguage('de');
    await setLanguage('en');
  }, 30_000);

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,STUB');
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await setLanguage('en');
  });

  it('writes the English sheet exactly as before, also after a switch and back', async () => {
    const english = await sheet();
    expect(sha(english)).toBe(ENGLISH_HASH);
    await setLanguage('de');
    await sheet();
    await setLanguage('en');
    expect(await sheet()).toBe(english);
  });

  it('writes the sheet in German, with names as stored and the shown catalogue names', async () => {
    await setLanguage('de');
    const html = await sheet();
    expect(html).toContain('<html lang="de">');
    expect(html).toContain('<title>Test house — Ground floor — Bauplan</title>');
    expect(html).toContain('<strong>Statistik</strong>');
    expect(html).toContain('<li>Bodenfläche: 64,0 m²</li>');
    expect(html).toContain('<li><span>🪑</span> Sitzmöbel: 2</li>');
    expect(html).toContain('<li>Bed &amp; Bath: 0 Objekte · $0 · 6,0 m²</li>');
    expect(html).toContain('🪑 Stuhl: 56,0 m außerhalb der Wände');
    expect(html).toContain('8 m × 8 m · 3 Objekte · $1.570');
  });
});

/** The English sheet before the blueprint was translated, footer renamed (#1190). */
const ENGLISH_HASH = '7044362116000ff71c859284f244a16ef0c3c31cff710a795e48d87e5b3917b3';
