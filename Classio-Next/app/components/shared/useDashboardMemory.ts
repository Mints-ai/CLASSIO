"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const THEME_STORAGE_KEY = "classio-theme";

/**
 * Loads dashboard state and theme once on mount and debounces localStorage writes
 * so rapid interactions (typing notes, toggling checks) do not block the main thread
 * or churn serialized JSON buffers.
 */
export function usePersistedDashboardState<T extends object>(
  storageKey: string,
  createInitialState: () => T,
  saveDelayMs = 250
) {
  const [state, setState] = useState<T>(createInitialState);
  const [darkMode, setDarkMode] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<T>;
        setState((prev) => ({ ...prev, ...parsed }));
      }
      if (window.localStorage.getItem(THEME_STORAGE_KEY) === "dark") {
        setDarkMode(true);
      }
    } catch {
      // Ignore storage read/parse errors in restricted browsing contexts.
    }
    setHydrated(true);
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    function save() {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(state));
        window.dispatchEvent(new CustomEvent("classio-dashboard-changed", { detail: storageKey }));
      } catch {
        // Ignore quota errors.
      }
    }
    if (saveDelayMs === 0) {
      save();
      return;
    }
    const timer = window.setTimeout(save, saveDelayMs);
    return () => window.clearTimeout(timer);
  }, [state, hydrated, storageKey, saveDelayMs]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage write errors.
    }
  }, [darkMode, hydrated]);

  return { state, setState, darkMode, setDarkMode };
}

/**
 * Manages a transient toast message with automatic timer replacement and unmount cleanup.
 */
export function useToastMessage(durationMs = 3200) {
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (msg: string) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setToast(msg);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setToast(null);
      }, durationMs);
    },
    [durationMs]
  );

  return { toast, showToast };
}
