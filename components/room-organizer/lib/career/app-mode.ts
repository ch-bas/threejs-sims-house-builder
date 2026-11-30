/**
 * Game or Home builder (#1036). STUB: the mode track implements these with
 * the same signatures (stored choice, validated; a tour writes nothing).
 */
import type { AppMode } from './types';

/** The chosen mode, or null on a first visit with no house. Never writes. */
export function getAppMode(): AppMode | null {
  return null;
}

export function setAppMode(mode: AppMode): void {
  void mode;
}

export function subscribeAppMode(listener: () => void): () => void {
  void listener;
  return () => {};
}
