import { describe, expect, it, beforeEach, vi } from "vitest";
beforeEach(() => { vi.resetModules(); window.history.replaceState({}, "", "/auth/demo"); });
describe("demo link secret", () => {
  it("strips the secret and retains it only across the router's clean replacement", async () => {
    const secret = "a".repeat(43);
    window.history.replaceState({ id: "route" }, "", `/auth/demo#${secret}`);
    const adapter = await import("../../../../frontend/src/lib/demoLink.web");
    expect(adapter.takeDemoLinkSecret()).toEqual({ secret, needsCleanRoute: true });
    expect(window.location.hash).toBe("");
    expect(adapter.takeDemoLinkSecret()).toEqual({ secret, needsCleanRoute: false });
    adapter.clearDemoLinkSecret();
    expect(adapter.takeDemoLinkSecret().secret).toBe("");
  });
  it("removes malformed fragments without accepting them", async () => {
    window.history.replaceState({}, "", "/auth/demo#wrong");
    const adapter = await import("../../../../frontend/src/lib/demoLink.web");
    expect(adapter.takeDemoLinkSecret().secret).toBe("");
    expect(window.location.hash).toBe("");
  });
});

it("accepts query links and removes the key while retaining unrelated parameters and history state", async () => {
  const secret = "b".repeat(43);
  window.history.replaceState({ id: "route" }, "", `/auth/demo?key=${secret}&from=application`);
  const adapter = await import("../../../../frontend/src/lib/demoLink.web");
  expect(adapter.takeDemoLinkSecret()).toEqual({ secret, needsCleanRoute: true });
  expect(window.location.search).toBe("?from=application");
  expect(window.history.state).toEqual({ id: "route" });
  expect(adapter.takeDemoLinkSecret()).toEqual({ secret, needsCleanRoute: false });
  adapter.clearDemoLinkSecret();
  expect(adapter.takeDemoLinkSecret().secret).toBe("");
});
it("does not reuse a previous key when a new malformed query key is supplied", async () => {
  const adapter = await import("../../../../frontend/src/lib/demoLink.web");
  window.history.replaceState({}, "", `/auth/demo#${"a".repeat(43)}`);
  adapter.takeDemoLinkSecret();
  window.history.replaceState({}, "", "/auth/demo?key=invalid");
  expect(adapter.takeDemoLinkSecret().secret).toBe("");
  expect(window.location.search).toBe("");
});
it("rejects empty or duplicate query keys rather than falling back to a fragment", async () => {
  const adapter = await import("../../../../frontend/src/lib/demoLink.web");
  const secret = "a".repeat(43);
  for (const query of ["key=", `key=${secret}&key=${secret}`]) {
    window.history.replaceState({}, "", `/auth/demo?${query}#${secret}`);
    expect(adapter.takeDemoLinkSecret()).toEqual({ secret: "", needsCleanRoute: true });
    expect(window.location.search + window.location.hash).toBe("");
  }
});
