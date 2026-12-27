"use client";

import { useCallback, useState, useSyncExternalStore } from "react";

// How someone left the interface (sidebar collapsed, sections open). Kept in
// this browser only, beside the sign-in tokens, so it works offline in the
// desktop edition. Never anything about the organisation's data.
function read<T>(key: string, fallback: T, valid: (value: unknown) => value is T): T {
  try {
    const stored = window.localStorage.getItem(key);
    const value: unknown = stored === null ? null : JSON.parse(stored);
    return valid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

// Only for components that never render on the server (everything behind
// AuthGate): the stored value is read on the first render, so the layout
// doesn't open one way and then jump to the other.
export function usePreference<T>(
  key: string,
  fallback: T,
  valid: (value: unknown) => value is T,
): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => (typeof window === "undefined" ? fallback : read(key, fallback, valid)));
  const save = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Private browsing or a full store: the choice lasts for this page.
      }
    },
    [key],
  );
  return [value, save];
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// Below Tailwind's `md`: lists become cards instead of wide tables.
export function useIsPhone(): boolean {
  return useMediaQuery("(max-width: 767px)");
}
