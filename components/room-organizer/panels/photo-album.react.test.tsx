// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoAlbum } from './photo-album';
import type { AlbumPhoto } from '../lib/photo-album';

afterEach(() => cleanup());

const MINUTE = 60_000;

function photo(id: string, minutesAgo: number, now: number): AlbumPhoto {
  return {
    id,
    houseId: 'house-a',
    takenAt: now - minutesAgo * MINUTE,
    hour: 12,
    weather: 'clear',
    image: new ArrayBuffer(8),
    imageType: 'image/jpeg',
    thumb: `data:image/jpeg;base64,${id}`,
  };
}

const channels = { download: vi.fn() };

describe('photo album: Before / after (#912)', () => {
  it('shows the first and the latest photo side by side, with their ages', () => {
    const now = Date.now();
    // Newest first, as the album lists them.
    const photos = [photo('latest', 3, now), photo('middle', 30, now), photo('first', 120, now)];
    render(<PhotoAlbum id="album" photos={photos} state="persistent" houseName="Cottage" channels={channels} />);
    const pair = screen.getByRole('region', { name: 'Before / after' });
    const sides = pair.querySelectorAll('figure');
    expect(sides).toHaveLength(2);
    expect(sides[0]?.querySelector('img')?.getAttribute('src')).toBe('data:image/jpeg;base64,first');
    expect(sides[1]?.querySelector('img')?.getAttribute('src')).toBe('data:image/jpeg;base64,latest');
    expect(within(pair).getByText('Before · 2 h ago')).toBeTruthy();
    expect(within(pair).getByText('After · 3 min ago')).toBeTruthy();
    // Every photo stays in the list below, with its own actions.
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('has no pair with a single photo', () => {
    const now = Date.now();
    render(<PhotoAlbum id="album" photos={[photo('only', 1, now)]} state="persistent" houseName="Cottage" channels={channels} />);
    expect(screen.queryByRole('region', { name: 'Before / after' })).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
