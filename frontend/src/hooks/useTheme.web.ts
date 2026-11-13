import "../styles/tokens.css";
import { useSyncExternalStore } from "react";
import { registerPageSurface } from "../lib/pageSurface";
import {
  resolveTheme,
  themePreference,
  type ThemePreference,
} from "../lib/theme";
const key = "afire.appearance";
const listeners = new Set<() => void>();
let preference: ThemePreference = "system";
let started = false;
let themeRoute: string | undefined;
function apply() {
  const path = themeRoute ?? window.location.pathname;
  const inApplication = path === "/app" || path.startsWith("/app/");
  document.documentElement.dataset.appTheme = inApplication
    ? resolveTheme(
        preference,
        window.matchMedia("(prefers-color-scheme: dark)").matches,
      )
    : "dark";
  listeners.forEach((listener) => listener());
}
/** Start before rendering the app; storage failures still allow a session preference. */
export function initializeTheme() {
  if (started || typeof window === "undefined") return;
  started = true;
  try {
    preference = themePreference(localStorage.getItem(key));
  } catch {
    /* Storage can be unavailable. */
  }
  apply();
  registerPageSurface("var(--app-token-surface)", "var(--app-token-ink)");
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", apply);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      preference = themePreference(event.newValue);
      apply();
    }
  });
}
/** Public routes have one fixed dark appearance; preference applies only inside /app. */
export function setThemeRoute(path: string) {
  themeRoute = path;
  initializeTheme();
  apply();
}
export function setThemePreference(value: ThemePreference) {
  initializeTheme();
  preference = value;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Keep the in-memory choice. */
  }
  apply();
}
export function useTheme() {
  initializeTheme();
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => preference,
    () => "system" as ThemePreference,
  );
  return { preference: value, setPreference: setThemePreference };
}

const resolvedListeners = new Set<() => void>();
let resolvedObserver: MutationObserver | undefined;
function subscribeResolvedTheme(listener: () => void) {
  resolvedListeners.add(listener);
  if (!resolvedObserver) {
    resolvedObserver = new MutationObserver(() =>
      resolvedListeners.forEach((notify) => notify()),
    );
    resolvedObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-app-theme"],
    });
  }
  return () => {
    resolvedListeners.delete(listener);
    if (!resolvedListeners.size) {
      resolvedObserver?.disconnect();
      resolvedObserver = undefined;
    }
  };
}
/** Read the applied appearance, including system changes and Storybook overrides. */
export function useResolvedTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribeResolvedTheme,
    () =>
      document.documentElement.dataset.appTheme === "dark" ? "dark" : "light",
    () => "light",
  );
}
