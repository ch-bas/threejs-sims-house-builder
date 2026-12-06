import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The boot, noscript, 404 and error boxes show English text in capitals while
// `<html lang>` already names the visitor's language. Uppercasing follows the
// element's language, so without `lang="en"` Turkish turns "Loading" into
// "LOADİNG" (#1147). The boot box and the 404 page speak the visitor's
// language since #1159: their scripts set the box's lang with the text.
const BOXES = ['page.tsx', 'layout.tsx', 'not-found.tsx', 'error.tsx'];
const BOX_LANG: Readonly<Record<string, string>> = { 'page.tsx': 'lang={lang}' };

describe('English boxes in the app shell', () => {
  it.each(BOXES)('%s marks its uppercase English box as English', (file) => {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    const box = source.indexOf('className="pc-glass pc-glass--dark"');
    expect(box).toBeGreaterThan(-1);
    expect(source.indexOf("textTransform: 'uppercase'", box)).toBeGreaterThan(box);
    const tagEnd = source.indexOf('>', box);
    expect(source.slice(box, tagEnd)).toContain(BOX_LANG[file] ?? 'lang="en"');
  });
});
