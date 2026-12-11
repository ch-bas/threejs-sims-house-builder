/**
 * A QR code encoder (ISO/IEC 18004), small and pure (#1177): byte mode,
 * error correction M or L, versions 1–40, the mask with the lowest penalty.
 * It draws share links, so it needs nothing else: no numeric or
 * alphanumeric segments, no ECI, no Kanji.
 */

export type QrEcc = 'L' | 'M';

export interface QrCode {
  readonly version: number;
  readonly ecc: QrEcc;
  readonly mask: number;
  /** Modules per side: 17 + 4 × version. */
  readonly size: number;
  /** Row-major, `size × size`; 1 is a dark module. */
  readonly modules: Uint8Array;
}

export type QrResult = { ok: true; code: QrCode } | { ok: false; reason: 'too-long'; bytes: number; maxBytes: number };

export interface QrOptions {
  /** One level only; by default M where it fits in the smallest version, else L. */
  readonly ecc?: QrEcc;
  /** Force a version (tests); refused as too long when the text doesn't fit it. */
  readonly version?: number;
  /** Force a mask 0–7 (tests); by default the lowest penalty. */
  readonly mask?: number;
}

const MIN_VERSION = 1;
const MAX_VERSION = 40;

// Error-correction codewords per block and number of blocks, by version (index 0 unused).
const ECC_PER_BLOCK: Readonly<Record<QrEcc, readonly number[]>> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
};
const BLOCKS: Readonly<Record<QrEcc, readonly number[]>> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
};
/** The two format-information bits of each level. */
const ECC_FORMAT_BITS: Readonly<Record<QrEcc, number>> = { L: 1, M: 0 };

/** Modules left for data and error correction once the function patterns are drawn. */
export function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

/** Data codewords (bytes) a version holds at a level. */
export function dataCodewords(version: number, ecc: QrEcc): number {
  return Math.floor(rawDataModules(version) / 8) - ECC_PER_BLOCK[ecc][version]! * BLOCKS[ecc][version]!;
}

/** Bytes of text a byte-mode code of this version and level carries. */
export function byteCapacity(version: number, ecc: QrEcc): number {
  const countBits = version <= 9 ? 8 : 16;
  return Math.floor((dataCodewords(version, ecc) * 8 - 4 - countBits) / 8);
}

/** The most bytes any code carries: version 40 at level L (2953). */
export const QR_MAX_BYTES = byteCapacity(MAX_VERSION, 'L');

// ---------------------------------------------------------------------------
// Reed–Solomon over GF(256), polynomial x^8 + x^4 + x^3 + x^2 + 1.

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j]!, root);
      if (j + 1 < degree) result[j] = result[j]! ^ result[j + 1]!;
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/** The error-correction codewords of one block. */
export function reedSolomon(data: ArrayLike<number>, degree: number): Uint8Array {
  const divisor = rsDivisor(degree);
  const result = new Uint8Array(degree);
  for (let index = 0; index < data.length; index++) {
    const factor = data[index]! ^ result[0]!;
    result.copyWithin(0, 1);
    result[degree - 1] = 0;
    for (let i = 0; i < degree; i++) result[i] = result[i]! ^ gfMultiply(divisor[i]!, factor);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Codewords.

function dataBits(bytes: Uint8Array, version: number, ecc: QrEcc): Uint8Array {
  const capacity = dataCodewords(version, ecc);
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  // Terminator, then whole bytes, then the alternating pad bytes.
  push(0, Math.min(4, capacity * 8 - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  const out = new Uint8Array(capacity);
  for (let i = 0; i < bits.length; i++) out[i >>> 3] = out[i >>> 3]! | (bits[i]! << (7 - (i & 7)));
  for (let i = bits.length / 8, pad = 0xec; i < capacity; i++, pad ^= 0xec ^ 0x11) out[i] = pad;
  return out;
}

/** Split into blocks, add error correction, interleave. */
function withErrorCorrection(data: Uint8Array, version: number, ecc: QrEcc): Uint8Array {
  const blocks = BLOCKS[ecc][version]!;
  const eccLength = ECC_PER_BLOCK[ecc][version]!;
  const raw = Math.floor(rawDataModules(version) / 8);
  const shortBlocks = blocks - (raw % blocks);
  const shortLength = Math.floor(raw / blocks);
  const parts: { data: Uint8Array; ecc: Uint8Array }[] = [];
  for (let i = 0, offset = 0; i < blocks; i++) {
    const length = shortLength - eccLength + (i < shortBlocks ? 0 : 1);
    const block = data.subarray(offset, offset + length);
    offset += length;
    parts.push({ data: block, ecc: reedSolomon(block, eccLength) });
  }
  const out = new Uint8Array(raw);
  let k = 0;
  for (let i = 0; i <= shortLength - eccLength; i++) {
    for (const part of parts) if (i < part.data.length) out[k++] = part.data[i]!;
  }
  for (let i = 0; i < eccLength; i++) for (const part of parts) out[k++] = part.ecc[i]!;
  return out;
}

// ---------------------------------------------------------------------------
// The matrix.

/** Centres of the alignment patterns, on both axes. */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const result = [6];
  for (let position = version * 4 + 10; result.length < count; position -= step) result.splice(1, 0, position);
  return result;
}

/** The 15 format bits (level and mask, BCH-coded and masked). */
export function formatBits(ecc: QrEcc, mask: number): number {
  const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** The 18 version bits (versions 7 and up). */
export function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

class Matrix {
  readonly modules: Uint8Array;
  readonly reserved: Uint8Array;
  readonly size: number;
  constructor(size: number) {
    this.size = size;
    this.modules = new Uint8Array(size * size);
    this.reserved = new Uint8Array(size * size);
  }
  set(x: number, y: number, dark: boolean): void {
    const index = y * this.size + x;
    this.modules[index] = dark ? 1 : 0;
    this.reserved[index] = 1;
  }
}

function bit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

function drawFunctionPatterns(matrix: Matrix, version: number): void {
  const { size } = matrix;
  for (let i = 0; i < size; i++) {
    matrix.set(6, i, i % 2 === 0);
    matrix.set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) matrix.set(x, y, distance !== 2 && distance !== 4);
      }
    }
  }
  const align = alignmentPositions(version);
  const last = align.length - 1;
  for (let i = 0; i <= last; i++) {
    for (let j = 0; j <= last; j++) {
      // Not on the finders.
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) matrix.set(align[i]! + dx, align[j]! + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }
  drawFormat(matrix, 0);
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      matrix.set(a, b, bit(bits, i));
      matrix.set(b, a, bit(bits, i));
    }
  }
}

function drawFormat(matrix: Matrix, bits: number): void {
  const { size } = matrix;
  for (let i = 0; i <= 5; i++) matrix.set(8, i, bit(bits, i));
  matrix.set(8, 7, bit(bits, 6));
  matrix.set(8, 8, bit(bits, 7));
  matrix.set(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) matrix.set(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) matrix.set(size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) matrix.set(8, size - 15 + i, bit(bits, i));
  // The dark module.
  matrix.set(8, size - 8, true);
}

function drawCodewords(matrix: Matrix, codewords: Uint8Array): void {
  const { size, modules, reserved } = matrix;
  const total = codewords.length * 8;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const index = y * size + right - j;
        if (reserved[index]) continue;
        // Remainder bits stay light.
        if (i < total) modules[index] = (codewords[i >>> 3]! >>> (7 - (i & 7))) & 1;
        i++;
      }
    }
  }
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(matrix: Matrix, mask: number): void {
  const { size, modules, reserved } = matrix;
  const test = MASKS[mask]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      if (!reserved[index] && test(x, y)) modules[index] = modules[index]! ^ 1;
    }
  }
}

/** The finder-like run 1:1:3:1:1 with four light modules on one side. */
function finderLikeCount(line: Uint8Array): number {
  let count = 0;
  const at = (i: number) => (i >= 0 && i < line.length ? line[i]! : 0);
  for (let i = 0; i + 7 <= line.length; i++) {
    if (!(at(i) && !at(i + 1) && at(i + 2) && at(i + 3) && at(i + 4) && !at(i + 5) && at(i + 6))) continue;
    const before = !at(i - 1) && !at(i - 2) && !at(i - 3) && !at(i - 4);
    const after = !at(i + 7) && !at(i + 8) && !at(i + 9) && !at(i + 10);
    if (before) count++;
    if (after) count++;
  }
  return count;
}

/** The standard's penalty score (rules N1–N4); lower is easier to read. */
export function penalty(modules: Uint8Array, size: number): number {
  let score = 0;
  const row = new Uint8Array(size);
  const column = new Uint8Array(size);
  for (let a = 0; a < size; a++) {
    for (let b = 0; b < size; b++) {
      row[b] = modules[a * size + b]!;
      column[b] = modules[b * size + a]!;
    }
    for (const line of [row, column]) {
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === line[i - 1]) {
          run++;
          continue;
        }
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
      score += 40 * finderLikeCount(line);
    }
  }
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = modules[y * size + x]!;
      dark += value;
      if (x + 1 < size && y + 1 < size && value === modules[y * size + x + 1] && value === modules[(y + 1) * size + x] && value === modules[(y + 1) * size + x + 1]) score += 3;
    }
  }
  const total = size * size;
  // Each 5% further from half dark costs 10.
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
}

function build(codewords: Uint8Array, version: number, ecc: QrEcc, mask: number): QrCode {
  const size = version * 4 + 17;
  const matrix = new Matrix(size);
  drawFunctionPatterns(matrix, version);
  drawCodewords(matrix, codewords);
  applyMask(matrix, mask);
  drawFormat(matrix, formatBits(ecc, mask));
  return { version, ecc, mask, size, modules: matrix.modules };
}

/** The version and level for `length` bytes: the smallest version, M before L. */
export function chooseVersion(length: number, options: Pick<QrOptions, 'ecc' | 'version'> = {}): { version: number; ecc: QrEcc } | null {
  const levels: readonly QrEcc[] = options.ecc ? [options.ecc] : ['M', 'L'];
  const versions = options.version !== undefined ? [options.version] : Array.from({ length: MAX_VERSION }, (_, i) => i + MIN_VERSION);
  for (const version of versions) {
    if (!Number.isInteger(version) || version < MIN_VERSION || version > MAX_VERSION) return null;
    for (const ecc of levels) if (length <= byteCapacity(version, ecc)) return { version, ecc };
  }
  return null;
}

/** The text as a QR code, or why it can't be one. */
export function encodeQr(text: string, options: QrOptions = {}): QrResult {
  const bytes = new TextEncoder().encode(text);
  const chosen = chooseVersion(bytes.length, options);
  if (!chosen) {
    const maxBytes = options.version !== undefined ? byteCapacity(Math.min(MAX_VERSION, Math.max(MIN_VERSION, options.version)), options.ecc ?? 'L') : options.ecc ? byteCapacity(MAX_VERSION, options.ecc) : QR_MAX_BYTES;
    return { ok: false, reason: 'too-long', bytes: bytes.length, maxBytes };
  }
  const { version, ecc } = chosen;
  const codewords = withErrorCorrection(dataBits(bytes, version, ecc), version, ecc);
  if (options.mask !== undefined) return { ok: true, code: build(codewords, version, ecc, options.mask) };
  let best: QrCode | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < MASKS.length; mask++) {
    const code = build(codewords, version, ecc, mask);
    const score = penalty(code.modules, code.size);
    if (score < bestScore) {
      best = code;
      bestScore = score;
    }
  }
  return { ok: true, code: best! };
}

/** Whether a module is dark; outside the code (the quiet zone) is light. */
export function isDark(code: QrCode, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < code.size && y < code.size && code.modules[y * code.size + x] === 1;
}

/**
 * The dark modules as one SVG path, in module units, offset by `border`
 * (the quiet zone): a `viewBox` of `0 0 size+2·border size+2·border`.
 * Runs along a row are merged, so a version-40 code stays a few tens of KB.
 */
export function qrSvgPath(code: QrCode, border = 4): string {
  const parts: string[] = [];
  for (let y = 0; y < code.size; y++) {
    let x = 0;
    while (x < code.size) {
      if (!isDark(code, x, y)) {
        x++;
        continue;
      }
      const start = x;
      while (isDark(code, x, y)) x++;
      parts.push(`M${start + border} ${y + border}h${x - start}v1h${start - x}z`);
    }
  }
  return parts.join('');
}
