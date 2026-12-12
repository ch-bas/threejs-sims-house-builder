import { describe, expect, it } from 'vitest';
import { withSingleSlashes } from './asset-url';

describe('withSingleSlashes (#1201)', () => {
  it('drops the doubled slash a trailing-slash assetPrefix leaves', () => {
    expect(withSingleSlashes('/threejs-sims-house-builder//_next/static/media/person-portraits.e3.webp')).toBe(
      '/threejs-sims-house-builder/_next/static/media/person-portraits.e3.webp'
    );
  });

  it('leaves a clean path, a scheme and a data URL alone', () => {
    expect(withSingleSlashes('/_next/static/media/a.webp')).toBe('/_next/static/media/a.webp');
    expect(withSingleSlashes('https://example.test//a//b.webp')).toBe('https://example.test/a/b.webp');
    expect(withSingleSlashes('data:image/webp;base64,AAAA')).toBe('data:image/webp;base64,AAAA');
  });
});
