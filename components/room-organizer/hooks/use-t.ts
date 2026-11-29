import { useSyncExternalStore } from 'react';
import { type Lang, type MessageId, getLanguage, subscribeLanguage, t } from '../lib/i18n';

/**
 * The translate function for a component (#1038): the component re-renders
 * when the language changes. Non-React code calls `t` from `lib/i18n`.
 */
export function useT(): typeof t {
  useLanguage();
  return t;
}

/** The current language; re-renders on a change. */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribeLanguage, getLanguage, () => 'en' as Lang);
}

export type { MessageId };
