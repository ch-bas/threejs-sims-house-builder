'use client';

import { useEffect, useSyncExternalStore } from 'react';

/*
 * The cosiness reading (#1125, lib/room-mood.ts) is loaded on first use:
 * the editor's main chunk has no room for it. Whoever shows it (the plan,
 * the zone chip, Statistics, the walkers) asks for it, and re-renders once
 * it is here; until then there is simply no reading.
 */

export type RoomMoodModule = typeof import('../lib/room-mood');

let loaded: RoomMoodModule | null = null;
let pending: Promise<RoomMoodModule> | null = null;
const listeners = new Set<() => void>();

/** The module once loaded, else null. */
export function roomMoodModule(): RoomMoodModule | null {
  return loaded;
}

/** Start loading the module (once); a failed load may be retried by the next caller. */
export function loadRoomMood(): Promise<RoomMoodModule> {
  pending ??= import('../lib/room-mood').then(
    (ready) => {
      loaded = ready;
      for (const listener of listeners) listener();
      return ready;
    },
    (error: unknown) => {
      pending = null;
      throw error;
    }
  );
  return pending;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const none = (): null => null;

/** The module, loading it while `wanted`; null until it is here. */
export function useRoomMoodModule(wanted: boolean): RoomMoodModule | null {
  useEffect(() => {
    // A chunk that failed to load leaves no reading; the next wanted render tries again.
    if (wanted && !loaded) loadRoomMood().catch(() => undefined);
  }, [wanted]);
  const ready = useSyncExternalStore(subscribe, roomMoodModule, none);
  return wanted ? ready : null;
}
