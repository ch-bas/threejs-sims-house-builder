import { useCallback, useSyncExternalStore } from 'react';
import { getAppMode, subscribeAppMode } from '../lib/career/app-mode';
import { EMPTY_CAREER, loadCareer, subscribeCareer } from '../lib/career/career-store';
import { careerFloorLimit, lockedText, typeLockedLevel, type FloorLimit } from '../lib/career/unlocks';
import { challengeById, challengeFloors } from '../lib/challenges';
import { useLayoutStore } from './use-layout-store';
import type { AppMode, CareerState } from '../lib/career/types';

const noSubscription = (): (() => void) => () => undefined;
const emptyCareer = (): CareerState => EMPTY_CAREER;

/**
 * The career save (#1025), re-rendering on a change here or in another tab.
 * Game mode only: free build never reads the career (it sees an empty one).
 */
export function useCareer(): CareerState {
  const game = useModeForLocks() === 'game';
  return useSyncExternalStore(game ? subscribeCareer : noSubscription, game ? loadCareer : emptyCareer, emptyCareer);
}

/** The chosen app mode (#1036), straight from the mode store; null until one is chosen. */
function useModeForLocks(): AppMode | null {
  return useSyncExternalStore(subscribeAppMode, getAppMode, () => null);
}

export interface CareerLocks {
  /** The level that unlocks an item type, or null when it can be placed now (#1026). */
  lockedLevel(type: string): number | null;
  /** Why a locked type can't be placed, in the language shown; null when it can. */
  lockReason(type: string): string | null;
  /** The storey limit now. */
  floorLimit: FloorLimit;
}

/**
 * What the career locks (#1026), for the catalogue tiles and the add-floor
 * buttons. Game mode only: in free build nothing is locked.
 */
export function useCareerLocks(): CareerLocks {
  const mode = useModeForLocks();
  const reputation = useCareer().reputation;
  // A commission or a challenge may always have the storeys its brief asks for (#1135), the level's beyond that (#1157).
  const briefFloors = useLayoutStore((state) => {
    const challenge = state.layout.challenge ? challengeById(state.layout.challenge.id) : undefined;
    return challenge ? challengeFloors(challenge) : (state.layout.commission?.brief?.lot.floors ?? 0);
  });
  const lockedLevel = useCallback((type: string) => typeLockedLevel(type, mode, reputation), [mode, reputation]);
  const lockReason = useCallback(
    (type: string) => {
      const level = typeLockedLevel(type, mode, reputation);
      return level === null ? null : lockedText(level);
    },
    [mode, reputation]
  );
  return { lockedLevel, lockReason, floorLimit: careerFloorLimit(mode, reputation, { briefFloors }) };
}
