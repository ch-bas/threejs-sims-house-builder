import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { capsTracking, crampedText, smallText, tightLine } from './type-floor';

// Hindi, Chinese and Japanese labels (#1148): caps tracking broke Devanagari
// words apart and 8–9 px labels were too small to read. Every small size and
// every caps tracking in the UI goes through the floor tokens, so a new one
// that doesn't is caught here.

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
// Canvas drawing (plan, exports, 3D labels) sizes its own text.
const SKIP = /(?:^|\/)(?:canvas-2d|three|lib|node_modules)\/|\.test\.tsx?$/;
// An English-only page with its own <html lang="en">.
const ENGLISH_ONLY = new Set(['app/global-error.tsx']);

function sources(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(REPO, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (SKIP.test(`${path}${entry.isDirectory() ? '/' : ''}`)) continue;
    if (entry.isDirectory()) out.push(...sources(path, ext));
    else if (ext.test(entry.name) && !ENGLISH_ONLY.has(path)) out.push(path);
  }
  return out;
}

const NUMBER = /(?<![\w.])(\d*\.?\d+)(?![\d.])/g;
const numbers = (text: string): number[] => [...text.matchAll(NUMBER)].map((m) => Number(m[1]));
/** Star rows keep their spacing: it separates the stars, not letters. */
const isStarRow = (line: string): boolean => line.includes('role="img"') || /\bSTARS\b/.test(line);

function offenders(): string[] {
  const found: string[] = [];
  for (const file of [...sources('components', /\.tsx$/), ...sources('app', /\.tsx$/)]) {
    readFileSync(join(REPO, file), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const at = `${file}:${i + 1}`;
        for (const m of line.matchAll(/fontSize:\s*([^,}\n]+)/g)) {
          const expr = (m[1] ?? '').replace(/(?:smallText|crampedText)\([^)]*\)/g, '');
          if (numbers(expr).some((n) => n < 10)) found.push(`${at} small fontSize without smallText`);
        }
        for (const m of line.matchAll(/text-\[(\d*\.?\d+)px\]/g)) {
          if (Number(m[1]) < 10) found.push(`${at} small text-[…px] without smallText`);
        }
        if (isStarRow(line)) return;
        for (const m of line.matchAll(/letterSpacing:\s*([^,}\n]+)/g)) {
          const expr = (m[1] ?? '').replace(/capsTracking\([^)]*\)|var\([^)]*\)/g, '');
          if (/(?<![-\w.])(?:\d*\.)?\d*[1-9]/.test(expr)) found.push(`${at} caps tracking without capsTracking`);
        }
        if (/\btracking-(?:wide|wider|widest)\b/.test(line)) found.push(`${at} tracking-wide* without capsTracking`);
      });
  }
  for (const file of ['app/globals.css', ...sources('components', /\.css$/)]) {
    readFileSync(join(REPO, file), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        const at = `${file}:${i + 1}`;
        const size = /font-size:\s*(\d*\.?\d+)px/.exec(line);
        if (size && Number(size[1]) < 10) found.push(`${at} small font-size without a floor token`);
        if (/letter-spacing:\s*(?:\d*\.)?\d*[1-9]/.test(line)) found.push(`${at} tracking without --pc-tr-uncased`);
      });
  }
  return found;
}

describe('type floor for scripts without capitals', () => {
  it('keeps the given value unless a floor is set', () => {
    expect(smallText(9)).toBe('max(9px, var(--pc-fs-floor, 0px))');
    expect(crampedText(6.5)).toBe('max(6.5px, var(--pc-fs-cramped, 0px))');
    expect(tightLine(1.1)).toBe('max(1.1, var(--pc-lh-floor, 0))');
    expect(capsTracking(0.16)).toBe('var(--pc-tr-uncased, 0.16em)');
  });

  it('routes every small label size and caps tracking through the floor tokens', () => {
    expect(offenders()).toEqual([]);
  });

  it('sets the floor for hi, zh and ja only', () => {
    const tokens = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
    const block = /:root:is\(:lang\(hi\), :lang\(zh\), :lang\(ja\)\) \{([^}]*)\}/.exec(tokens)?.[1] ?? '';
    for (const rule of ['--pc-tr-caps: 0;', '--pc-tr-mode: 0;', '--pc-tr-uncased: 0;', '--pc-fs-floor: 10px;', '--pc-fs-cramped: 9px;', '--pc-lh-floor: 1.4;']) {
      expect(block).toContain(rule);
    }
    // Defined nowhere else, so every other language keeps each given value.
    expect(tokens.match(/--pc-(?:tr-uncased|fs-floor|fs-cramped|lh-floor):/g)).toHaveLength(4);
  });
});
