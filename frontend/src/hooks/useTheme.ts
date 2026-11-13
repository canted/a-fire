import { useState } from "react";
import type { ThemePreference } from "../lib/theme";
/** Native appearance adaptation remains deferred with native runtime acceptance. */
export function initializeTheme() {}
export function setThemeRoute(_path: string) {}
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>("light");
  return { preference, setPreference };
}
export function useResolvedTheme(): "light" | "dark" {
  return "light";
}
