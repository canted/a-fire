import "reflect-metadata";
import { expect, it } from "vitest";
import { ApplicationPolicy } from "@server/runtime/application-policy";

it("keeps ordinary sessions usable without a demo implementation", async () => {
  const policy = new ApplicationPolicy();
  const identity = policy.readIdentity({ sub: "7" }, { userId: 7, sessionId: null, exp: null });
  expect(identity).toEqual({ userId: 7, sessionId: null, exp: null });
  await expect(policy.validateSession(identity)).resolves.toBeNull();
  expect(policy.tokenClaims()).toEqual({});
});

it("rejects legacy and scoped demo claims when the implementation is absent", () => {
  const policy = new ApplicationPolicy();
  for (const claims of [{ demo: "old-session" }, { restriction: { kind: "demo", id: "session" } }])
    expect(() => policy.readIdentity(claims, { userId: 7, sessionId: null, exp: null })).toThrow("Session unavailable");
  expect(() => policy.tokenClaims({ id: "session", expires_at: new Date(Date.now() + 10000) })).toThrow("Session unavailable");
});

it("does not reinterpret retained demo accounts as ordinary refresh sessions", () => {
  expect(() => new ApplicationPolicy().assertAccountSession({ demo_generation_id: 2 })).toThrow("Session unavailable");
});
