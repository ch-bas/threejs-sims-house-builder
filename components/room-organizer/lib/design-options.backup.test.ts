// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { makeLayout } from './__testfixtures__/fixtures';
import { createBackup, describeRestore, inlineBackupPlanImages, parseBackup, restoreBackup, summarizeBackup } from './backup';
import { describeContents } from './backup-file';
import { DESIGN_OPTIONS_KEY, listOptions, makeOption, optionLayout } from './design-options';
import { tenantOfKey } from './storage-meter';

afterEach(() => {
  window.localStorage.clear();
});

describe('design options in a backup (#1113)', () => {
  it('round-trips: the file carries the open option as on screen, a restore adds the set', () => {
    const house = makeLayout({ id: 'h1', name: 'Kept' });
    makeOption(house);
    const onScreen = { ...house, name: 'Changed on screen' };
    const bundle = createBackup(onScreen);
    expect(bundle.designOptions).toHaveLength(1);

    window.localStorage.clear();
    const parsed = parseBackup(JSON.stringify(bundle));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.bundle.designOptions).toHaveLength(1);
    const other = makeLayout({ id: 'other' });
    const report = restoreBackup(parsed.bundle, other);
    expect(report.designOptions).toBe(2);
    expect(describeRestore(report)).toContain('2 design options');
    expect(listOptions('h1').map((option) => option.letter)).toEqual(['A', 'B']);
    expect(optionLayout({ ...house, id: 'h1' }, 'A')?.name).toBe('Kept');
  });

  it('leaves the part out when there are none, and counts a bad part as unreadable', () => {
    expect(createBackup(makeLayout()).designOptions).toBeUndefined();
    const parsed = parseBackup(JSON.stringify({ ...createBackup(makeLayout()), designOptions: 'junk' }));
    expect(parsed.ok && parsed.bundle.invalid).toBe(1);
  });

  it('names the options in the restore question and reports a taken letter as left out', () => {
    const house = makeLayout({ id: 'h1', name: 'Here' });
    makeOption(house);
    const bundle = createBackup(house);
    const parsed = parseBackup(JSON.stringify({ ...bundle, designOptions: [{ houseId: 'h1', active: null, options: [{ letter: 'A', savedAt: 1, layout: makeLayout({ id: 'h1', name: 'Other A' }) }] }] }));
    if (!parsed.ok) throw new Error('parse');
    expect(describeContents(summarizeBackup(parsed.bundle))).toContain('1 design option');
    const report = restoreBackup(parsed.bundle, house);
    expect(report.failed).toEqual([]);
    expect(describeRestore(report)).toContain('whose letter this house already uses');
  });

  it('keeps the options part when images are inlined', async () => {
    const house = makeLayout({ id: 'h1' });
    makeOption(house);
    const bundle = { ...createBackup(house), planImages: {} };
    const inlined = await inlineBackupPlanImages({ ...bundle, main: { ...house, floorPlanImageRef: 'missing' } });
    expect(inlined.designOptions).toHaveLength(1);
  });

  it('counts against the library in the storage meter', () => {
    expect(tenantOfKey(DESIGN_OPTIONS_KEY)).toBe('library');
  });
});
