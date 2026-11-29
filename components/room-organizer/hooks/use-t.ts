import { useMemo, useSyncExternalStore } from 'react';
import { type Lang, type MessageId, getLanguage, subscribeLanguage, t } from '../lib/i18n';

/**
 * The translate function for a component (#1038): the component re-renders
 * when the language changes. Non-React code calls `t` from `lib/i18n`.
 */
export function useT(): typeof t {
  const lang = useLanguage();
  // A new function per language, so memos and callbacks keyed on it follow a switch.
  return useMemo(() => {
    void lang;
    return ((id, params) => t(id, params)) as typeof t;
  }, [lang]);
}

/** The current language; re-renders on a change. */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribeLanguage, getLanguage, () => 'en' as Lang);
}

export type { MessageId };
