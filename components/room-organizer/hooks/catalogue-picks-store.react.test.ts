// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAVOURITES_KEY, RECENT_PIECES_KEY } from '../lib/catalogue-picks';
import { FURNITURE_CATALOG } from '../lib/constants';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import {
  noteRecentPiece,
  resetCataloguePicksForTests,
  toggleFavouritePiece,
  useFavouritePieces,
  useRecentPieces,
  withdrawRecentPieceNoted,
} from './catalogue-picks-store';
import type { CatalogItem } from '../lib/types';

const sofa = (FURNITURE_CATALOG as readonly CatalogItem[]).find((entry) => entry.type === 'sofa')!;

describe('the catalogue picks store (#1116)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTourPhaseForTests();
    resetCataloguePicksForTests();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.location.hash = '';
    resetTourPhaseForTests();
    resetCataloguePicksForTests();
  });

  it('reads the stored lists once, dropping what it does not understand', () => {
    localStorage.setItem(FAVOURITES_KEY, JSON.stringify(['sofa:Sofa', 4, 'sofa:Sofa']));
    localStorage.setItem(RECENT_PIECES_KEY, '{not json');
    const { result } = renderHook(() => ({ favourites: useFavouritePieces(), recent: useRecentPieces() }));
    expect(result.current.favourites).toEqual(['sofa:Sofa']);
    expect(result.current.recent).toEqual([]);
  });

  it('stores a star and a placed piece as they happen', () => {
    const { result } = renderHook(() => ({ favourites: useFavouritePieces(), recent: useRecentPieces() }));
    act(() => toggleFavouritePiece('sofa:Sofa'));
    act(() => noteRecentPiece({ ...sofa, color: sofa.variants![1]!.color }));
    expect(result.current.favourites).toEqual(['sofa:Sofa']);
    expect(result.current.recent).toEqual(['sofa:Sofa#1']);
    expect(localStorage.getItem(FAVOURITES_KEY)).toBe('["sofa:Sofa"]');
    expect(localStorage.getItem(RECENT_PIECES_KEY)).toBe('["sofa:Sofa#1"]');
    // A piece the catalogue doesn't have is no recent piece.
    act(() => noteRecentPiece({ type: 'sofa', name: 'My sofa', color: '#000000' }));
    expect(result.current.recent).toEqual(['sofa:Sofa#1']);
  });

  it('writes nothing during a tour, and stores the change once the tour ends', () => {
    window.location.hash = '#layout=2.abc';
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const { result } = renderHook(() => useFavouritePieces());
    act(() => toggleFavouritePiece('sofa:Sofa'));
    act(() => noteRecentPiece(sofa));
    expect(result.current).toEqual(['sofa:Sofa']);
    expect(set).not.toHaveBeenCalled();
    act(() => setTourPhase('kept'));
    expect(localStorage.getItem(FAVOURITES_KEY)).toBe('["sofa:Sofa"]');
    expect(localStorage.getItem(RECENT_PIECES_KEY)).toBe('["sofa:Sofa"]');
  });

  it('never writes the lists it loaded back when nothing changed', () => {
    localStorage.setItem(FAVOURITES_KEY, '["sofa:Sofa"]');
    window.location.hash = '#layout=2.abc';
    renderHook(() => useFavouritePieces());
    // Another tab stars something while this one shows the tour.
    localStorage.setItem(FAVOURITES_KEY, '["sofa:Sofa","chair:Chair"]');
    act(() => setTourPhase('kept'));
    expect(localStorage.getItem(FAVOURITES_KEY)).toBe('["sofa:Sofa","chair:Chair"]');
  });

  it('writes over what storage holds now: another tab\'s stars and pieces stay', () => {
    const { result } = renderHook(() => ({ favourites: useFavouritePieces(), recent: useRecentPieces() }));
    // Another tab stars a chair and places a desk after this one read the lists.
    localStorage.setItem(FAVOURITES_KEY, '["chair:Chair"]');
    localStorage.setItem(RECENT_PIECES_KEY, '["desk:Desk"]');
    act(() => toggleFavouritePiece('sofa:Sofa'));
    act(() => noteRecentPiece(sofa));
    expect(localStorage.getItem(FAVOURITES_KEY)).toBe('["chair:Chair","sofa:Sofa"]');
    expect(localStorage.getItem(RECENT_PIECES_KEY)).toBe('["sofa:Sofa","desk:Desk"]');
    expect(result.current.favourites).toEqual(['chair:Chair', 'sofa:Sofa']);
  });

  it('takes a cancelled placement back out of Recent, or back to where it stood', () => {
    localStorage.setItem(RECENT_PIECES_KEY, '["desk:Desk","sofa:Sofa"]');
    const { result } = renderHook(() => useRecentPieces());
    act(() => noteRecentPiece(sofa));
    expect(result.current).toEqual(['sofa:Sofa', 'desk:Desk']);
    act(() => withdrawRecentPieceNoted(sofa));
    expect(result.current).toEqual(['desk:Desk', 'sofa:Sofa']);
    expect(localStorage.getItem(RECENT_PIECES_KEY)).toBe('["desk:Desk","sofa:Sofa"]');
    const chair = (FURNITURE_CATALOG as readonly CatalogItem[]).find((entry) => entry.type === 'chair')!;
    act(() => noteRecentPiece(chair));
    act(() => withdrawRecentPieceNoted(chair));
    expect(result.current).toEqual(['desk:Desk', 'sofa:Sofa']);
    // Only the last piece noted can be taken back.
    act(() => withdrawRecentPieceNoted(sofa));
    expect(result.current).toEqual(['desk:Desk', 'sofa:Sofa']);
  });
});
