import { expect, it, vi } from "vitest";
import { requestEmailSignIn } from "../../../../frontend/src/lib/api/emailSignIn";

const token = (demo = true) => ({
  accessToken: `x.${btoa(JSON.stringify({ sub: "7", ...(demo ? { demo: "sandbox" } : {}) }))}.x`,
  refreshToken: "refresh",
});
it("ends a demo only after requesting succeeds, without creating a real session", async () => {
  const demo = token();
  const storage = { read: vi.fn().mockResolvedValue(demo) };
  const client = {
    post: vi.fn().mockResolvedValue(undefined),
    setSession: vi.fn(),
  };
  await requestEmailSignIn(client, storage, { email: "real@example.com" });
  expect(client.post).toHaveBeenCalledWith("/v1/auth/request_otp", {
    email: "real@example.com",
  });
  expect(client.setSession).toHaveBeenCalledExactlyOnceWith(null);
  expect(client.post.mock.invocationCallOrder[0]).toBeLessThan(
    client.setSession.mock.invocationCallOrder[0],
  );
});
it("preserves the demo on request failure", async () => {
  const client = {
    post: vi.fn().mockRejectedValue(new Error("Unavailable")),
    setSession: vi.fn(),
  };
  await expect(
    requestEmailSignIn(
      client,
      { read: async () => token() },
      { email: "real@example.com" },
    ),
  ).rejects.toThrow("Unavailable");
  expect(client.setSession).not.toHaveBeenCalled();
});
it("does not discard a real session or a concurrent account switch", async () => {
  const client = { post: vi.fn(), setSession: vi.fn() };
  await requestEmailSignIn(
    client,
    { read: async () => token(false) },
    { email: "real@example.com" },
  );
  const storage = {
    read: vi
      .fn()
      .mockResolvedValueOnce(token())
      .mockResolvedValueOnce(token(false)),
  };
  await requestEmailSignIn(client, storage, { email: "real@example.com" });
  expect(client.setSession).not.toHaveBeenCalled();
});
