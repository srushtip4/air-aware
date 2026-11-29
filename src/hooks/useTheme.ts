import { useCallback, useEffect, useState } from 'react';
import { loadStoredTheme, saveStoredTheme, type ThemeMode } from '../lib/storage';

export interface UseThemeResult {
  theme: ThemeMode;
  toggleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const [theme, setTheme] = useState<ThemeMode>(loadStoredTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      saveStoredTheme(next);
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
