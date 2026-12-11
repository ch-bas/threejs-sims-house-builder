import { afterEach, describe, expect, it, vi } from 'vitest';
import { tinyGlb } from './__testfixtures__/tiny-glb';
import { createMemoryModelBackend, hashModel, keepModel, readModel, setModelBackendForTests, setModelOpenerForTests, type ModelBackend } from './model-store';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';

function bytesOf(data: Uint8Array): ArrayBuffer {
  return data.slice().buffer;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetTourPhaseForTests();
  setModelBackendForTests(null);
});

describe('model store (#1179)', () => {
  it('keeps a model under the SHA-256 of its bytes and reads it back after the session', async () => {
    const records = new Map<string, ArrayBuffer>();
    setModelBackendForTests(createMemoryModelBackend(records));
    const bytes = bytesOf(tinyGlb());
    const kept = await keepModel(bytes);
    expect(kept).toEqual({ ref: await hashModel(bytes), stored: true });
    expect(kept!.ref).toMatch(/^sha256-[0-9a-f]{64}$/);
    expect(records.has(kept!.ref)).toBe(true);
    // A new session (a reload): only the store has it.
    setModelBackendForTests(createMemoryModelBackend(records));
    const read = await readModel(kept!.ref);
    expect(new Uint8Array(read!)).toEqual(new Uint8Array(bytes));
  });

  it('keeps it for the session only where there is no store', async () => {
    setModelBackendForTests(null);
    const bytes = bytesOf(tinyGlb({ size: [2, 1, 1] }));
    const kept = await keepModel(bytes);
    expect(kept?.stored).toBe(false);
    expect(await readModel(kept!.ref)).not.toBeNull();
  });

  it('reports a write that does not read back as not stored', async () => {
    const lossy: ModelBackend = { put: () => Promise.resolve(), get: () => Promise.resolve(null) };
    setModelBackendForTests(lossy);
    const kept = await keepModel(bytesOf(tinyGlb({ size: [3, 1, 1] })));
    expect(kept?.stored).toBe(false);
  });

  it('treats a record that does not hash to its ref as missing', async () => {
    const records = new Map<string, ArrayBuffer>();
    const ref = await hashModel(bytesOf(tinyGlb()));
    records.set(ref!, bytesOf(tinyGlb({ size: [9, 9, 9] })));
    setModelBackendForTests(createMemoryModelBackend(records));
    expect(await readModel(ref!)).toBeNull();
    expect(await readModel('not-a-ref')).toBeNull();
  });

  it('reads and writes nothing in a tour', async () => {
    const records = new Map<string, ArrayBuffer>();
    setModelBackendForTests(createMemoryModelBackend(records));
    const kept = await keepModel(bytesOf(tinyGlb()));
    setTourPhase('touring');
    expect(await readModel(kept!.ref)).toBeNull();
    expect(await keepModel(bytesOf(tinyGlb({ size: [4, 1, 1] })))).toBeNull();
    expect(records.size).toBe(1);
  });

  it('tries IndexedDB again after an open that failed, not "no store" for the session (minor 6)', async () => {
    vi.stubGlobal('indexedDB', {});
    const records = new Map<string, ArrayBuffer>();
    const open = vi.fn<(factory: IDBFactory) => Promise<ModelBackend>>()
      .mockRejectedValueOnce(new DOMException('Blocked', 'VersionError'))
      .mockResolvedValue(createMemoryModelBackend(records));
    setModelOpenerForTests(open);
    const first = await keepModel(bytesOf(tinyGlb({ size: [5, 1, 1] })));
    expect(first?.stored).toBe(false);
    const second = await keepModel(bytesOf(tinyGlb({ size: [6, 1, 1] })));
    expect(second?.stored).toBe(true);
    expect(open).toHaveBeenCalledTimes(2);
    // Opened now: kept for the rest of the session.
    await keepModel(bytesOf(tinyGlb({ size: [7, 1, 1] })));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
