import { describe, expect, it } from 'vitest';
import { coverCrop } from './user-image-loader';

describe('photo cover crop (#1111)', () => {
  it('fills the surface, cropping the long side of the image, centred', () => {
    // A 3:2 photo on a square frame shows two thirds of its width.
    expect(coverCrop(1.5, 1)).toEqual({ x: 1 / 1.5, y: 1 });
    // A portrait photo on a wide TV shows a band of its height.
    expect(coverCrop(0.5, 2)).toEqual({ x: 1, y: 0.25 });
    expect(coverCrop(1, 1)).toEqual({ x: 1, y: 1 });
  });
});
