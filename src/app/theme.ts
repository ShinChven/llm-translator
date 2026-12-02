import { isThemePreference } from "../shared/constants";
import type { ThemePreference } from "../shared/types";

const CACHE_KEY = "llm-translator:theme";

/**
 * Pins the M3 baseline scheme to light or dark, or lets it follow the OS.
 * The choice is mirrored in localStorage so the next panel opens in the right
 * mode before the settings arrive from chrome.storage; otherwise every color
 * transition would animate from the OS mode on each open.
 */
export function applyTheme(theme: ThemePreference): void {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.m3Theme;
  } else {
    root.dataset.m3Theme = theme;
  }
  try {
    localStorage.setItem(CACHE_KEY, theme);
  } catch {
    // Storage can be unavailable; the stored settings still apply the theme.
  }
}

/** Applies the last theme seen, before the first render. */
export function applyCachedTheme(): void {
  try {
    const theme = localStorage.getItem(CACHE_KEY);
    if (isThemePreference(theme)) applyTheme(theme);
  } catch {
    // Fall back to the OS mode until the settings load.
  }
}
