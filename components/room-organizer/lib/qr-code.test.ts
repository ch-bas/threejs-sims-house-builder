import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import {
  alignmentPositions,
  byteCapacity,
  chooseVersion,
  encodeQr,
  formatBits,
  isDark,
  penalty,
  QR_MAX_BYTES,
  qrSvgPath,
  reedSolomon,
  versionBits,
  type QrCode,
  type QrEcc,
  type QrOptions,
} from './qr-code';

function encoded(text: string, options: QrOptions = {}): QrCode {
  const result = encodeQr(text, options);
  if (!result.ok) throw new Error('expected a code');
  return result.code;
}

function rows(code: QrCode): string[] {
  const out: string[] = [];
  for (let y = 0; y < code.size; y++) out.push(Array.from(code.modules.subarray(y * code.size, (y + 1) * code.size)).join(''));
  return out;
}

/** FNV-1a over the rows, to pin larger matrices without pasting them. */
function fingerprint(code: QrCode): string {
  const text = rows(code).join('');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

describe('QR building blocks', () => {
  it('computes Reed–Solomon codewords (the standard 1-M "HELLO WORLD" example)', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect([...reedSolomon(data, 10)]).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it('computes the format information table', () => {
    const table: Record<QrEcc, string[]> = {
      L: ['111011111000100', '111001011110011', '111110110101010', '111100010011101', '110011000101111', '110001100011000', '110110001000001', '110100101110110'],
      M: ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'],
    };
    for (const ecc of ['L', 'M'] as const) {
      table[ecc].forEach((bits, mask) => expect(formatBits(ecc, mask).toString(2).padStart(15, '0')).toBe(bits));
    }
  });

  it('computes the version information', () => {
    expect(versionBits(7)).toBe(0x07c94);
    expect(versionBits(21)).toBe(0x15683);
    expect(versionBits(40)).toBe(0x28c69);
  });

  it('places the alignment patterns', () => {
    expect(alignmentPositions(1)).toEqual([]);
    expect(alignmentPositions(2)).toEqual([6, 18]);
    expect(alignmentPositions(7)).toEqual([6, 22, 38]);
    expect(alignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(alignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });

  it('knows the byte-mode capacities', () => {
    expect(byteCapacity(1, 'M')).toBe(14);
    expect(byteCapacity(1, 'L')).toBe(17);
    expect(byteCapacity(10, 'M')).toBe(213);
    expect(byteCapacity(40, 'M')).toBe(2331);
    expect(QR_MAX_BYTES).toBe(2953);
  });

  it('picks the smallest version, M before L within it', () => {
    expect(chooseVersion(14)).toEqual({ version: 1, ecc: 'M' });
    expect(chooseVersion(15)).toEqual({ version: 1, ecc: 'L' });
    expect(chooseVersion(18)).toEqual({ version: 2, ecc: 'M' });
    expect(chooseVersion(2953)).toEqual({ version: 40, ecc: 'L' });
    expect(chooseVersion(2954)).toBeNull();
    expect(chooseVersion(20, { ecc: 'M', version: 1 })).toBeNull();
  });
});

describe('encodeQr', () => {
  it('draws the known 1-M "HELLO" symbol with mask 0', () => {
    const code = encoded('HELLO', { ecc: 'M', mask: 0 });
    expect(code.version).toBe(1);
    expect(rows(code)).toEqual([
      '111111100111001111111',
      '100000101011001000001',
      '101110100010001011101',
      '101110100011001011101',
      '101110101010101011101',
      '100000100110101000001',
      '111111101010101111111',
      '000000000101100000000',
      '101010100101000010010',
      '101010000110001000010',
      '000001100110100011111',
      '101011010110001000010',
      '011001110110101010100',
      '000000001011010100110',
      '111111100001011100111',
      '100000100011110110000',
      '101110101011011100111',
      '101110100100001100110',
      '101110101010100010101',
      '100000100110001010010',
      '111111101010101100111',
    ]);
  });

  it('draws the known 2-M symbol of a short link with mask 3', () => {
    const code = encoded('https://example.com/', { ecc: 'M', mask: 3 });
    expect(code.version).toBe(2);
    expect(rows(code)).toEqual([
      '1111111011011100101111111',
      '1000001011101100101000001',
      '1011101000010111101011101',
      '1011101011010111001011101',
      '1011101000001111101011101',
      '1000001001101110101000001',
      '1111111010101010101111111',
      '0000000010101001100000000',
      '1011011101111001101001011',
      '1110010100010100010100010',
      '1010111000111100111110000',
      '1111000001100110000001100',
      '1001101101000001011010111',
      '0000010111110111111110001',
      '0101111000001010100010110',
      '1010010100001101111110001',
      '0011011111110001111111111',
      '0000000010101100100010101',
      '1111111010011000101010111',
      '1000001010101001100010010',
      '1011101001011100111111010',
      '1011101011101111011011111',
      '1011101010011100011010110',
      '1000001001000001011010100',
      '1111111010101010011111111',
    ]);
  });

  // Matrices checked module for module against an independent encoder.
  it.each([
    ['a'.repeat(200), 'M', 2, 10, '134d7aff'],
    ['x'.repeat(500), 'L', 6, 15, 'c324e5f8'],
    ['é漢字 mixed ✓'.repeat(30), 'M', 7, 18, '55d2d410'],
    ['q'.repeat(1200), 'M', 4, 29, 'd6d83a74'],
    ['z'.repeat(2953), 'L', 1, 40, '94f10328'],
  ] as const)('matches the reference matrix (%#)', (text, ecc, mask, version, hash) => {
    const code = encoded(text, { ecc, mask });
    expect(code.version).toBe(version);
    expect(code.size).toBe(version * 4 + 17);
    expect(fingerprint(code)).toBe(hash);
  });

  it('matches the reference for share-link-shaped text, version and level chosen on its own', () => {
    const link = 'https://ch-bas.github.io/house/#layout=2.' + 'Zz09_-'.repeat(60);
    const code = encoded(link, { mask: 0 });
    expect([code.version, code.ecc]).toEqual([13, 'L']);
    expect(fingerprint(code)).toBe('bea806ff');
  });

  it('keeps finders, timing and the dark module on any mask', () => {
    const code = encoded('https://example.com/#layout=2.abc');
    const n = code.size;
    for (const [x, y] of [
      [0, 0],
      [n - 7, 0],
      [0, n - 7],
    ] as const) {
      expect(isDark(code, x, y)).toBe(true);
      expect(isDark(code, x + 1, y + 1)).toBe(false);
      expect(isDark(code, x + 3, y + 3)).toBe(true);
    }
    for (let i = 8; i < n - 8; i++) expect(isDark(code, i, 6)).toBe(i % 2 === 0);
    expect(isDark(code, 8, n - 8)).toBe(true);
    expect(isDark(code, -1, 0)).toBe(false);
  });

  it('writes the chosen level and mask into both format copies', () => {
    const code = encoded('https://example.com/', { ecc: 'L', mask: 5 });
    const n = code.size;
    let first = 0;
    let second = 0;
    const firstCells: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    firstCells.forEach(([x, y], i) => (first |= Number(isDark(code, x, y)) << i));
    for (let i = 0; i < 8; i++) second |= Number(isDark(code, n - 1 - i, 8)) << i;
    for (let i = 8; i < 15; i++) second |= Number(isDark(code, 8, n - 15 + i)) << i;
    expect(first).toBe(formatBits('L', 5));
    expect(second).toBe(formatBits('L', 5));
  });

  it('picks the mask with the lowest penalty', () => {
    const text = 'https://example.com/#layout=2.' + 'k3J_'.repeat(40);
    const best = encoded(text);
    for (let mask = 0; mask < 8; mask++) {
      const other = encoded(text, { mask });
      expect(penalty(best.modules, best.size)).toBeLessThanOrEqual(penalty(other.modules, other.size));
    }
  });

  it('refuses text longer than any code, saying by how much', () => {
    expect(encodeQr('z'.repeat(2954))).toEqual({ ok: false, reason: 'too-long', bytes: 2954, maxBytes: 2953 });
    // Bytes, not characters: three per CJK character.
    expect(encodeQr('漢'.repeat(1000))).toMatchObject({ ok: false, bytes: 3000 });
    expect(encodeQr('z'.repeat(2400), { ecc: 'M' })).toMatchObject({ ok: false, maxBytes: 2331 });
  });

  it('encodes the longest code in reasonable CPU time', () => {
    const { result, cpuMs } = measureCpu(() => encodeQr('z'.repeat(2953)));
    expect(result.ok).toBe(true);
    expect(cpuMs).toBeLessThan(1500);
  });
});

describe('qrSvgPath', () => {
  it('draws each dark run once, inside the quiet zone', () => {
    const code = encoded('HELLO', { ecc: 'M', mask: 0 });
    const path = qrSvgPath(code, 4);
    // The top finder row: seven dark, then the rest of row 0.
    expect(path.startsWith('M4 4h7v1h-7z')).toBe(true);
    const darkModules = code.modules.reduce((sum, value) => sum + value, 0);
    const drawn = [...path.matchAll(/h(\d+)v1/g)].reduce((sum, match) => sum + Number(match[1]), 0);
    expect(drawn).toBe(darkModules);
    expect(path).not.toMatch(/M[0-3] /);
  });
});
