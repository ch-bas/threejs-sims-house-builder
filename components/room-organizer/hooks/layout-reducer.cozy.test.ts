import { describe, expect, it } from 'vitest';
import { cozyLayout, cozyPromptById } from '../lib/cozy-prompts';
import { decodeShareUrl, encodeShareUrl } from '../lib/share';
import { layoutReducer, type LayoutState } from './layout-reducer';

const ORIGIN = 'https://example.test/app/';
const prompt = cozyPromptById('guest-room')!;

describe('leaving a cosy prompt (#1124)', () => {
  it('clears the prompt and keeps the room', () => {
    const state: LayoutState = { layout: cozyLayout(prompt), activeFloorIndex: 0 };
    const next = layoutReducer(state, { type: 'clearCozy' });
    expect(next).not.toBe(state);
    expect('cozy' in next.layout).toBe(false);
    expect(next.layout.floors).toBe(state.layout.floors);
    expect(next.layout.name).toBe(state.layout.name);
  });

  it('is a no-op (same state) on a free house', () => {
    const { cozy: _gone, ...free } = cozyLayout(prompt);
    const state: LayoutState = { layout: free, activeFloorIndex: 0 };
    expect(layoutReducer(state, { type: 'clearCozy' })).toBe(state);
  });

  it('never rides a share link', async () => {
    const { url } = await encodeShareUrl(cozyLayout(prompt), ORIGIN);
    const shared = await decodeShareUrl(url.slice(url.indexOf('#')));
    expect(shared).not.toBeNull();
    expect(shared!.cozy).toBeUndefined();
    expect(shared!.width).toBe(prompt.width);
  });
});
