import { describe, expect, it } from 'vitest';
import { arHandoffUrl, arRequested, handoffButtonShown, tourArChoice, withoutArParam } from './ar-handoff';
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

describe('what each end of the hand-off shows', () => {
  it('offers Quick Look first, then WebXR, and says "no AR" only once both checks are in', () => {
    expect(tourArChoice(true, null)).toBe('quick-look');
    expect(tourArChoice(true, true)).toBe('quick-look');
    expect(tourArChoice(false, true)).toBe('webxr');
    expect(tourArChoice(null, true)).toBe('webxr');
    expect(tourArChoice(null, false)).toBe('pending');
    expect(tourArChoice(false, null)).toBe('pending');
    expect(tourArChoice(false, false)).toBe('none');
  });

  it('shows the desktop button only once AR is known not to start here', () => {
    expect(handoffButtonShown(false, false)).toBe(true);
    // The WebXR probe still out (a wide Android tablet): nothing yet, no flash.
    expect(handoffButtonShown(false, null)).toBe(false);
    expect(handoffButtonShown(false, true)).toBe(false);
    expect(handoffButtonShown(true, false)).toBe(false);
  });
});
