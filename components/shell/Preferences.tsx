"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Theme = "dark" | "light";
export type Density = "comfortable" | "compact";

interface Prefs {
  theme: Theme;
  density: Density;
  setTheme: (t: Theme) => void;
  setDensity: (d: Density) => void;
  toggleTheme: () => void;
}

const PrefsContext = createContext<Prefs | null>(null);

const THEME_KEY = "sentinel.theme";
const DENSITY_KEY = "sentinel.density";

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode: preference lasts for this tab only */
  }
}

/**
 * Inline script for <head>: applies the saved theme and density before first paint (no flash),
 * and skips the boot screen after the first visit in a session.
 */
export const PREFS_SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem("${THEME_KEY}");d.dataset.theme=t==="dark"?"dark":"light";var n=localStorage.getItem("${DENSITY_KEY}");d.dataset.density=n==="compact"?"compact":"comfortable";if(sessionStorage.getItem("sentinel.booted"))d.setAttribute("data-booted","");}catch(e){}})();`;

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const [density, setDensityState] = useState<Density>("comfortable");

  useEffect(() => {
    setThemeState(read(THEME_KEY, ["dark", "light"] as const, "light"));
    setDensityState(read(DENSITY_KEY, ["comfortable", "compact"] as const, "comfortable"));
  }, []);

  const setTheme = useCallback((t: Theme) => {
    setThemeState(t);
    document.documentElement.dataset.theme = t;
    write(THEME_KEY, t);
  }, []);

  const setDensity = useCallback((d: Density) => {
    setDensityState(d);
    document.documentElement.dataset.density = d;
    write(DENSITY_KEY, d);
  }, []);

  const value = useMemo(
    () => ({ theme, density, setTheme, setDensity, toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark") }),
    [theme, density, setTheme, setDensity],
  );

  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePreferences(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePreferences must be used inside <PreferencesProvider>");
  return ctx;
}
