import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeBackupRestored } from '../lib/backup-file';
import { useTourPhase } from './use-tour-phase';

const STORAGE_KEY = 'standalone-room-organizer-recent-colors';

interface UseRecentColorsOptions {
  /** Maximum number of recent colours retained. Defaults to 8. */
  max?: number;
}

export interface UseRecentColorsResult {
  recent: readonly string[];
  pushColor(color: string): void;
}

/**
 * Persisted LRU of hand-picked colours. Most recent first.
 * The colour palette swatches live elsewhere; this hook only tracks
 * choices that came from the freeform colour input.
 */
export function useRecentColors({ max = 8 }: UseRecentColorsOptions = {}): UseRecentColorsResult {
  const [recent, setRecent] = useState<readonly string[]>(() => loadInitial(max));
  // A shared-link tour writes nothing to storage (#722); a pick made during
  // it is stored once the tour ends. Only a pick is ever written: the list
  // read at mount is never written back over one another tab stored since.
  const touring = useTourPhase() === 'touring';
  const picked = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || touring || !picked.current) return;
    picked.current = false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch {
      /* ignore quota errors */
    }
  }, [recent, touring]);

  // A backup restore can replace the stored list (#707): show it, and pick
  // from it, instead of writing this tab's old list back.
  useEffect(() => subscribeBackupRestored(() => setRecent(loadInitial(max))), [max]);

  const pushColor = useCallback(
    (color: string) => {
      const normalised = color.toLowerCase();
      picked.current = true;
      setRecent((current) => {
        const filtered = current.filter((entry) => entry.toLowerCase() !== normalised);
        return [normalised, ...filtered].slice(0, max);
      });
    },
    [max]
  );

  return { recent, pushColor };
}

function loadInitial(max: number): readonly string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string').slice(0, max);
  } catch {
    return [];
  }
}
