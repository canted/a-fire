import { beforeEach, expect, it, vi } from "vitest";
import type { SessionTransport } from "../../../../frontend/src/lib/api/transport";
const browser = vi.hoisted(() => ({
  supported: vi.fn(() => true),
  authenticate: vi.fn(),
  register: vi.fn(),
}));
vi.mock("../../../../frontend/node_modules/@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: browser.supported,
  startAuthentication: browser.authenticate,
  startRegistration: browser.register,
}));
import {
  addPasskey,
  passkeyError,
  signInWithPasskey,
} from "../../../../frontend/src/lib/passkeys.web";
const post = vi.fn(),
  setSession = vi.fn();
const client = { post, setSession } as unknown as SessionTransport;
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(window, "isSecureContext", {
    configurable: true,
    value: true,
  });
  browser.supported.mockReturnValue(true);
});
it("runs explicit nonconditional authentication and persists verified session tokens", async () => {
  post
    .mockResolvedValueOnce({
      options: { challenge: "request" },
      challengeId: "ceremony",
    })
    .mockResolvedValueOnce({ accessToken: "access", refreshToken: "refresh" });
  browser.authenticate.mockResolvedValue({ id: "credential" });
  await signInWithPasskey(client);
  expect(browser.authenticate).toHaveBeenCalledWith({
    optionsJSON: { challenge: "request" },
  });
  expect(post).toHaveBeenLastCalledWith(
    "/v1/auth/passkeys/authentication/verify",
    { challengeId: "ceremony", response: { id: "credential" } },
  );
  expect(setSession).toHaveBeenCalledWith({
    accessToken: "access",
    refreshToken: "refresh",
  });
});
it("does not claim the account has no keys when a browser cancels", async () => {
  post.mockResolvedValueOnce({ options: {}, challengeId: "cancelled" });
  browser.authenticate.mockRejectedValue(
    new DOMException("Cancelled", "NotAllowedError"),
  );
  await expect(signInWithPasskey(client)).rejects.toThrow(
    "Sign-in with a passkey failed",
  );
  expect(setSession).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledTimes(1);
});
it("keeps email recovery available when passkeys are unsupported", async () => {
  browser.supported.mockReturnValue(false);
  await expect(signInWithPasskey(client)).rejects.toThrow(
    "Sign in with email instead",
  );
  expect(post).not.toHaveBeenCalled();
});
it("never establishes a session from an incomplete sign-in response", async () => {
  post
    .mockResolvedValueOnce({ options: {}, challengeId: "request" })
    .mockResolvedValueOnce({ accessToken: "access" });
  browser.authenticate.mockResolvedValue({ id: "credential" });
  await expect(signInWithPasskey(client)).rejects.toThrow("Sign-in failed");
  expect(setSession).not.toHaveBeenCalled();
});
it("adds another named credential through the authenticated registration owner", async () => {
  post
    .mockResolvedValueOnce({
      options: { challenge: "register" },
      challengeId: "enrollment",
    })
    .mockResolvedValueOnce(undefined);
  browser.register.mockResolvedValue({ id: "new-key" });
  await addPasskey(client, "Backup key");
  expect(post).toHaveBeenLastCalledWith(
    "/v1/auth/passkeys/registration/verify",
    {
      challengeId: "enrollment",
      response: { id: "new-key" },
      name: "Backup key",
    },
  );
  expect(setSession).not.toHaveBeenCalled();
});
it("explains duplicate registration without losing the existing key", () => {
  expect(
    passkeyError(new DOMException("Duplicate", "InvalidStateError")).message,
  ).toContain("already added");
});
