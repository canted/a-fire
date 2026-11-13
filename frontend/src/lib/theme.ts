/** Appearance preference is device-local; it does not belong to the session or drafts. */
export type ThemePreference = "system" | "light" | "dark";
export function themePreference(value: unknown): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}
export function resolveTheme(preference: ThemePreference, systemDark: boolean) {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}
