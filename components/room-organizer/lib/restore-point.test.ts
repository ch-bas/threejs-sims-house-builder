import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_LAYOUT as REDUCER_INITIAL_LAYOUT } from '../hooks/layout-reducer';
import { autoAnswerConfirms } from './__testfixtures__/confirm';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { cozyLayout, cozyPromptById } from './cozy-prompts';
import { INITIAL_GROUND_FLOOR, INITIAL_LAYOUT } from './initial-layout';
import { confirmReplace, snapshotBeforeReplace } from './restore-point';
import { parseStoredLayout } from './schema';
import { recordSnapshot } from './version-history';
import type { ConfirmOptions } from './confirm-dialog';
import type { RoomLayout } from './types';

vi.mock('./version-history', () => ({
  recordSnapshot: vi.fn(),
}));

const mockedRecord = vi.mocked(recordSnapshot);

const furnished = () =>
  makeLayout({ name: 'Furnished', floors: [makeFloor({ items: [makeItem()] })] });

describe('snapshotBeforeReplace (#298)', () => {
  beforeEach(() => {
    mockedRecord.mockReset();
    mockedRecord.mockReturnValue(true);
  });

  it('forces a restore point of a furnished layout', () => {
    const layout = furnished();
    snapshotBeforeReplace(layout);
    expect(mockedRecord).toHaveBeenCalledTimes(1);
    expect(mockedRecord).toHaveBeenCalledWith(layout, { force: true });
  });

  it('snapshots when only an upper floor holds items', () => {
    const layout = makeLayout({
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First Floor', items: [makeItem()] })],
    });
    snapshotBeforeReplace(layout);
    expect(mockedRecord).toHaveBeenCalledWith(layout, { force: true });
  });

  it('snapshots an item-less layout that carries a floor-plan image', () => {
    const layout = makeLayout({ floorPlanImage: 'data:image/png;base64,AAAA' });
    snapshotBeforeReplace(layout);
    expect(mockedRecord).toHaveBeenCalledWith(layout, { force: true });
  });

  it('skips an empty house', () => {
    snapshotBeforeReplace(INITIAL_LAYOUT);
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('skips a cosy prompt’s untouched shell, not a furnished one (#1124)', () => {
    const shell = cozyLayout(cozyPromptById('guest-room')!);
    snapshotBeforeReplace({ ...shell, id: 'house-1' });
    expect(mockedRecord).not.toHaveBeenCalled();
    const floor = shell.floors[0]!;
    const furnished = { ...shell, floors: [{ ...floor, items: [...floor.items, makeItem()] }] };
    snapshotBeforeReplace(furnished);
    expect(mockedRecord).toHaveBeenCalledWith(furnished, { force: true });
  });

  it('skips a missing layout', () => {
    snapshotBeforeReplace(null);
    snapshotBeforeReplace(undefined);
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('swallows a throwing recordSnapshot', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockedRecord.mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => snapshotBeforeReplace(furnished())).not.toThrow();
    expect(mockedRecord).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('snapshotBeforeReplace — structure counts as work (#298)', () => {
  it.each([
    ['interior walls', makeLayout({ floors: [makeFloor({ interiorWalls: [{ id: 'w', x1: 0, z1: 0, x2: 1, z2: 0 }] })] })],
    ['a second floor', makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First Floor' })] })],
    ['a sloped site', makeLayout({ terrain: { frontY: 1, backY: 0 } })],
    ['a dormer', makeLayout({ roof: { style: 'gable', color: '#5d3a23', dormers: [{ id: 'd', side: 'south', width: 2, offset: 0 }] } as never })],
  ])('snapshots an unfurnished house with %s', (_label, layout) => {
    vi.mocked(recordSnapshot).mockClear();
    snapshotBeforeReplace(layout);
    expect(recordSnapshot).toHaveBeenCalledTimes(1);
  });
});

describe('untouched means "the initial layout" (#346)', () => {
  const withFloor = (patch: Partial<typeof INITIAL_GROUND_FLOOR>): RoomLayout => ({
    ...INITIAL_LAYOUT,
    floors: [{ ...INITIAL_GROUND_FLOOR, ...patch }],
  });

  it.each([
    ['room zones', withFloor({ zones: [{ id: 'z', name: 'Living', color: '#fff', x: 0, z: 0, w: 2, d: 2 }] })],
    ['a floor colour', withFloor({ floorColor: '#000000' })],
    ['a floor pattern', withFloor({ floorPattern: 'tile' })],
    ['wall colours', withFloor({ wallColors: { north: '#123456' } })],
    ['a storey height', withFloor({ height: 3.5 })],
    ['a resized room', { ...INITIAL_LAYOUT, width: 12 }],
    ['a roof style', { ...INITIAL_LAYOUT, roof: { ...INITIAL_LAYOUT.roof, style: 'flat' as const } }],
    ['neighbours', { ...INITIAL_LAYOUT, neighbours: { west: true } }],
  ])('snapshots and confirms over a house with only %s', async (_label, layout) => {
    vi.mocked(recordSnapshot).mockClear();
    snapshotBeforeReplace(layout);
    expect(recordSnapshot).toHaveBeenCalledTimes(1);
    const ask = vi.fn(() => Promise.resolve(false));
    expect(await confirmReplace(layout, 'x', { ask: ask })).toBe(false);
  });

  it('treats a renamed or reloaded initial layout as untouched', () => {
    vi.mocked(recordSnapshot).mockClear();
    snapshotBeforeReplace({ ...INITIAL_LAYOUT, name: 'Beach house' });
    const reloaded = parseStoredLayout(JSON.parse(JSON.stringify(INITIAL_LAYOUT)));
    expect(reloaded).not.toBeNull();
    snapshotBeforeReplace(reloaded);
    expect(recordSnapshot).not.toHaveBeenCalled();
  });

  it('is the layout the editor starts from', () => {
    expect(INITIAL_LAYOUT).toEqual(REDUCER_INITIAL_LAYOUT);
  });
});

describe('confirmReplace (#364)', () => {
  it('asks in the app, never with the native confirm (#649)', async () => {
    const native = vi.fn(() => true);
    vi.stubGlobal('window', { confirm: native });
    try {
      const auto = autoAnswerConfirms(true);
      expect(await confirmReplace(furnished(), 'the Bedroom template')).toBe(true);
      expect(auto.asked.map((question) => question.title)).toEqual(['Replace your current house with the Bedroom template?']);
      auto.stop();
      expect(native).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('replaces an untouched house without asking', async () => {
    const ask = vi.fn(() => Promise.resolve(false));
    expect(await confirmReplace(INITIAL_LAYOUT, 'the Bedroom template', { ask: ask })).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks once before replacing a house with work, naming what replaces it', async () => {
    const ask = vi.fn((_question: ConfirmOptions) => Promise.resolve(true));
    expect(await confirmReplace(furnished(), 'the Bedroom template', { ask: ask })).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0].title).toBe('Replace your current house with the Bedroom template?');
    expect(ask.mock.calls[0]![0].body).toMatch(/^Undo restores it/);
  });

  it('adds a note to the question, such as the hard budget’s sell-back', async () => {
    const ask = vi.fn((_question: ConfirmOptions) => Promise.resolve(true));
    await confirmReplace(furnished(), 'the Bedroom template', { ask, note: ' With the hard budget on, it sells back.' });
    expect(ask.mock.calls[0]![0].body).toMatch(/Undo restores it.* With the hard budget on, it sells back\.$/);
  });

  it('declining keeps the house', async () => {
    expect(await confirmReplace(furnished(), '“Cabin”', { ask: () => Promise.resolve(false) })).toBe(false);
  });

  it('treats structure as work too', async () => {
    const ask = vi.fn(() => Promise.resolve(false));
    const walled = makeLayout({ floors: [makeFloor({ interiorWalls: [{ id: 'w', x1: 0, z1: 0, x2: 1, z2: 0 }] })] });
    expect(await confirmReplace(walled, 'this restore point', { ask: ask })).toBe(false);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
