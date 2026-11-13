import { expect, it, vi } from "vitest";

it("persists explicit choices, follows system changes and recovers a cross-tab reset", async () => {
  let dark = true;
  const changes = new Set<() => void>();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: dark, addEventListener: (_: string, cb: () => void) => changes.add(cb) })));
  const { initializeTheme, setThemePreference, setThemeRoute } = await import("../../../../frontend/src/hooks/useTheme.web");
  localStorage.clear();
  localStorage.setItem("afire.appearance", "light");
  initializeTheme();
  expect(document.documentElement.dataset.appTheme).toBe("dark");
  setThemeRoute("/app");
  expect(document.documentElement.dataset.appTheme).toBe("light");
  setThemePreference("system");
  expect(document.documentElement.dataset.appTheme).toBe("dark");
  setThemePreference("light");
  expect(localStorage.getItem("afire.appearance")).toBe("light");
  dark = true;
  changes.forEach(cb => cb());
  expect(document.documentElement.dataset.appTheme).toBe("light");
  window.dispatchEvent(new StorageEvent("storage", { key: "afire.appearance", newValue: null }));
  expect(document.documentElement.dataset.appTheme).toBe("dark");
  dark = false;
  changes.forEach(cb => cb());
  expect(document.documentElement.dataset.appTheme).toBe("light");
  // Public routes always stay dark, including after preference and OS changes.
  for (const path of ["/", "/auth", "/auth/verify", "/invites/abc", "/missing"]) {
    setThemeRoute(path);
    setThemePreference("light");
    expect(document.documentElement.dataset.appTheme).toBe("dark");
    setThemePreference("system");
    dark = false;
    changes.forEach(cb => cb());
    expect(document.documentElement.dataset.appTheme).toBe("dark");
    dark = true;
    changes.forEach(cb => cb());
    expect(document.documentElement.dataset.appTheme).toBe("dark");
  }
  setThemePreference("light");
  setThemeRoute("/app/rooms/1");
  expect(document.documentElement.dataset.appTheme).toBe("light");
  expect(localStorage.getItem("afire.appearance")).toBe("light");
  vi.unstubAllGlobals();
});
