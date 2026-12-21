import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nextTileIndex } from '../hooks/use-keyboard-placement';
import { NAV_KEYS } from './keymap';

// The catalogue grid and the roving tabs must take arrows from the key
// table (#1287). A literal in either hook can drift from the other.

const HOOKS = [join(__dirname, '../hooks/use-keyboard-placement.ts'), join(__dirname, '../hooks/roving-keys.ts')];

describe('navigation keys', () => {
  it('come from the key table', () => {
    expect(NAV_KEYS).toEqual({
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      home: 'Home',
      end: 'End',
    });
    expect(nextTileIndex(NAV_KEYS.right, 0, 8, 4)).toBe(1);
    expect(nextTileIndex(NAV_KEYS.home, 6, 8, 4)).toBe(0);
    expect(nextTileIndex(NAV_KEYS.end, 0, 8, 4)).toBe(7);
    for (const file of HOOKS) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/'(?:Arrow(?:Up|Down|Left|Right)|Home|End)'/);
    }
  });
});
