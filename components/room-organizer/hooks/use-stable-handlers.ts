import { useInsertionEffect, useRef, useState } from 'react';

type Handler = (...args: never[]) => unknown;

/**
 * `useEvent` for a set of handlers: one object whose functions never change
 * identity but always run the latest render's handler, for the memoised
 * drawer and HUD (#3). The keys must be the same on every render; like
 * `useEvent`, for event handlers only, never called during render.
 */
export function useStableHandlers<T extends Record<string, Handler>>(handlers: T): T {
  const handlersRef = useRef(handlers);
  // Insertion effects run before every layout effect, so a child's layout
  // effect that calls a handler already sees this render's one.
  useInsertionEffect(() => {
    handlersRef.current = handlers;
  });
  const [stable] = useState(() => {
    const entries = Object.keys(handlers).map((key) => [key, (...args: unknown[]) => (handlersRef.current[key] as (...a: unknown[]) => unknown)(...args)]);
    return Object.fromEntries(entries) as T;
  });
  return stable;
}
