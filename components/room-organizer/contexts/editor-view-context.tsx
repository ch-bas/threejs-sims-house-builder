'use client';

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { useLanguage } from '../hooks/use-t';
import { getDisplayUnit, type LengthUnit } from '../lib/format';
import type { EditorViewActions, EditorViewState, EditorViewStore } from '../hooks/editor-view-store';
import type { ViewSettings } from '../lib/types';

// The context carries the store itself, whose identity never changes, so the
// provider never re-renders a consumer; consumers subscribe to the fields they
// select (#3, #148).
const EditorViewContext = createContext<EditorViewStore | null>(null);

export function EditorViewProvider({ store, children }: { store: EditorViewStore; children: ReactNode }): JSX.Element {
  return <EditorViewContext.Provider value={store}>{children}</EditorViewContext.Provider>;
}

export function useEditorViewStore(): EditorViewStore {
  const store = useContext(EditorViewContext);
  if (!store) throw new Error('useEditorViewStore must be used within an EditorViewProvider');
  return store;
}

/** Subscribe to one slice; the selector must return a stable value (a field, not a new object). */
export function useEditorView<T>(selector: (state: EditorViewState) => T): T {
  return useStore(useEditorViewStore(), selector);
}

export function useEditorViewActions(): EditorViewActions {
  return useEditorView((state) => state.actions);
}

/**
 * The named view settings, re-rendering only when one of them changes —
 * never select the whole `view`, which changes four times a second while the
 * time of day auto-cycles.
 */
export function useViewSettings<K extends keyof ViewSettings>(...keys: readonly K[]): Pick<ViewSettings, K> {
  return useEditorView(
    useShallow((state: EditorViewState) => {
      const picked = {} as Pick<ViewSettings, K>;
      for (const key of keys) picked[key] = state.view[key];
      return picked;
    })
  );
}

const subscribeNothing = (): (() => void) => () => {};

/**
 * The unit lengths are shown in (#725); a component that writes one
 * re-renders on a switch, and on a language switch too, which changes how
 * numbers are written (#1042). Outside an editor (a panel rendered on its
 * own) it is the display unit, metres unless set.
 */
export function useLengthUnit(): LengthUnit {
  useLanguage();
  const store = useContext(EditorViewContext);
  return useSyncExternalStore(store?.subscribe ?? subscribeNothing, () => (store ? store.getState().lengthUnit : getDisplayUnit()));
}
