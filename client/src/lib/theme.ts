/** What the reader chose: a fixed theme, or whatever their system prefers. */
export type ThemePreference = "light" | "dark" | "system";
/** A theme as shown on screen. */
export type Theme = "light" | "dark";

/** localStorage key; index.html reads it too, to set the theme before the first paint. */
export const THEME_STORAGE_KEY = "ripple-theme";

const ORDER: ThemePreference[] = ["system", "light", "dark"];

/** The stored preference, or "system" when nothing (or something unrecognised) is stored. */
export function parseThemePreference(stored: string | null): ThemePreference {
  return ORDER.find((preference) => preference === stored) ?? "system";
}

/** The theme to show for this preference, given whether the system prefers dark. */
export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

/** The preference the theme toggle switches to next. */
export function nextThemePreference(preference: ThemePreference): ThemePreference {
  return ORDER[(ORDER.indexOf(preference) + 1) % ORDER.length]!;
}
