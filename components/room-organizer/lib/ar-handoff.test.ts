import { describe, expect, it } from 'vitest';
import { arHandoffUrl, arRequested, withoutArParam } from './ar-handoff';
import { isShareHash } from './share';

describe('AR hand-off links', () => {
  it('adds the flag before the hash, leaving the hash as it was', () => {
    const link = 'https://example.com/house/#layout=2.abc-_';
    const ar = arHandoffUrl(link);
    expect(ar).toBe('https://example.com/house/?ar#layout=2.abc-_');
    expect(isShareHash(new URL(ar).hash)).toBe(true);
    expect(arRequested(new URL(ar).search)).toBe(true);
  });

  it('joins an existing query and never adds the flag twice', () => {
    expect(arHandoffUrl('https://example.com/?x=1#layout=2.a')).toBe('https://example.com/?x=1&ar#layout=2.a');
    expect(arHandoffUrl('https://example.com/?ar#layout=2.a')).toBe('https://example.com/?ar#layout=2.a');
    expect(arHandoffUrl('https://example.com/')).toBe('https://example.com/?ar');
  });

  it('reads and drops the flag from a query', () => {
    expect(arRequested('')).toBe(false);
    expect(arRequested('?x=1')).toBe(false);
    expect(arRequested('?x=1&ar')).toBe(true);
    expect(withoutArParam('?ar')).toBe('');
    expect(withoutArParam('?x=1&ar=1')).toBe('?x=1');
  });
});
