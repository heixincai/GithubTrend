"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  DEFAULT_THEME, isThemeId, LEGACY_THEME_STORAGE_KEYS, THEME_STORAGE_KEY, type ThemeId,
} from "@/lib/theme";

const ThemeContext = createContext<{ theme: ThemeId; setTheme: (theme: ThemeId) => void } | null>(null);

export function ThemeRoot({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);
  const initialized = useRef(false);

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const legacySaved = LEGACY_THEME_STORAGE_KEYS
      .map((key) => localStorage.getItem(key))
      .find((value) => isThemeId(value));
    const initialTheme = isThemeId(saved) ? saved : legacySaved || null;
    const initial = initialTheme || DEFAULT_THEME;
    setThemeState(initial);
    localStorage.setItem(THEME_STORAGE_KEY, initial);
    document.documentElement.dataset.theme = initial;
    initialized.current = true;
  }, []);

  useEffect(() => {
    if (!initialized.current) return;
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function setTheme(next: ThemeId) {
    setThemeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    document.documentElement.dataset.theme = next;
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeRoot");
  return context;
}
