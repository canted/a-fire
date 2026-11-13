import { afterEach, expect, it, vi } from "vitest";
let subject: string | undefined = "9101";
vi.mock("../../../../frontend/src/hooks/useSession", () => ({ useSession: () => ({ subject }) }));
const { act, createElement: h } = await import("../../../../frontend/node_modules/react/index.js");
const { createRoot } = await import("../../../../frontend/node_modules/react-dom/client.js");
const { useProjectOnboarding } = await import("../../../../frontend/src/hooks/useProjectOnboarding.web");
const { projectOnboardingStorage } = await import("../../../../frontend/src/lib/roomOnboardingStorage.web");
let root: ReturnType<typeof createRoot> | undefined;
afterEach(async () => { if (root) await act(async () => root!.unmount()); root = undefined; document.body.innerHTML = ""; vi.restoreAllMocks(); });

it("shares dismissal across entry-point remounts while keeping another account's introduction unseen", async () => {
  const host = document.createElement("div"); document.body.append(host);
  let state: ReturnType<typeof useProjectOnboarding>;
  function Screen() { state = useProjectOnboarding(); return h("span", null, state.dismissed ? "seen" : "unseen"); }
  root = createRoot(host);
  await act(async () => root!.render(h(Screen)));
  expect(state!.ready).toBe(true);
  expect(state!.dismissed).toBe(false);
  await act(async () => state!.dismiss());
  expect(host.textContent).toBe("seen");
  expect(localStorage.getItem("afire.project-introduction.v1:9101")).toBe("dismissed");
  await act(async () => root!.render(h(Screen, { key: "new-project" })));
  expect(state!.dismissed).toBe(true);
  subject = "9102";
  await act(async () => root!.render(h(Screen, { key: "other-account" })));
  expect(state!.dismissed).toBe(false);
  subject = undefined;
  await act(async () => root!.render(h(Screen, { key: "signed-out" })));
  expect(state!.ready).toBe(false);
  await act(async () => state!.dismiss());
  expect(localStorage.getItem("afire.project-introduction.v1:undefined")).toBeNull();
});

it("receives another tab's acknowledgement through the canonical storage subscription", async () => {
  subject = "9103";
  const host = document.createElement("div"); document.body.append(host);
  function Screen() { return h("span", null, useProjectOnboarding().dismissed ? "seen" : "unseen"); }
  root = createRoot(host);
  await act(async () => root!.render(h(Screen)));
  expect(host.textContent).toBe("unseen");
  localStorage.setItem("afire.project-introduction.v1:9103", "dismissed");
  await act(async () => window.dispatchEvent(new StorageEvent("storage", { key: "afire.project-introduction.v1:9103" })));
  expect(host.textContent).toBe("seen");
});

it("keeps account-scoped acknowledgement when browser storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("blocked"); });
  expect(projectOnboardingStorage.isDismissed(9104)).toBe(false);
  projectOnboardingStorage.dismiss(9104);
  expect(projectOnboardingStorage.isDismissed(9104)).toBe(true);
  expect(projectOnboardingStorage.isDismissed(9105)).toBe(false);
});
