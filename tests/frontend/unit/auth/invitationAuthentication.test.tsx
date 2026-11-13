import { afterEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ request: vi.fn(), verify: vi.fn(), passkey: vi.fn() }));
vi.mock("../../../../frontend/src/hooks/useSession", () => ({
  useSession: () => ({ ready: true, signedIn: false, error: null }),
  useAuthentication: () => ({ request: { trigger: auth.request, isMutating: false }, verify: { trigger: auth.verify, isMutating: false } }),
}));
vi.mock("../../../../frontend/src/hooks/usePasskeys", () => ({
  usePasskeySignIn: () => ({ trigger: auth.passkey, isMutating: false }),
}));
const { act, createElement: h } = await import("../../../../frontend/node_modules/react/index.js");
const { createRoot } = await import("../../../../frontend/node_modules/react-dom/client.js");
const { useInvitationAuthentication } = await import("../../../../frontend/src/hooks/useInvitationAuthentication");
let root: ReturnType<typeof createRoot> | undefined;
let form: ReturnType<typeof useInvitationAuthentication>;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.clearAllMocks();
});
async function mount(onAuthenticated: () => Promise<void>) {
  const host = document.createElement("div"); document.body.append(host);
  function Harness() {
    form = useInvitationAuthentication({ invitation: "valid-invitation-token", onAuthenticated });
    return null;
  }
  root = createRoot(host);
  await act(async () => root!.render(h(Harness)));
}
it("sends the invitation context with the code request but does not accept the invitation", async () => {
  const accept = vi.fn();
  await mount(accept);
  await act(async () => form.setEmail(" artist@example.com "));
  await act(async () => form.submit());
  expect(auth.request).toHaveBeenCalledWith({ email: "artist@example.com", invitation: "valid-invitation-token" });
  expect(form.sent).toBe(true);
  expect(form.email).toBe("artist@example.com");
  expect(form.canResend).toBe(false);
  expect(auth.verify).not.toHaveBeenCalled();
  expect(accept).not.toHaveBeenCalled();
});
it("awaits invitation acceptance after verification and retries acceptance without consuming the code twice", async () => {
  const accept = vi.fn().mockRejectedValueOnce(new Error("Could not claim this invitation.")).mockResolvedValue(undefined);
  await mount(accept);
  await act(async () => form.setEmail("artist@example.com"));
  await act(async () => form.submit());
  await act(async () => form.setCode("12a3456"));
  await act(async () => form.submit());
  expect(auth.verify).toHaveBeenCalledWith({ email: "artist@example.com", token: "123456" });
  expect(form.error).toBe("Could not claim this invitation.");
  expect(form.code).toBe("123456");
  expect(form.authenticated).toBe(true);
  await act(async () => form.submit());
  expect(auth.verify).toHaveBeenCalledTimes(1);
  expect(accept).toHaveBeenCalledTimes(2);
  expect(form.error).toBeUndefined();
});
it("does not claim an invitation when passkey sign-in fails", async () => {
  const accept = vi.fn();
  auth.passkey.mockRejectedValueOnce(new Error("Passkey cancelled."));
  await mount(accept);
  await act(async () => form.usePasskey());
  expect(form.error).toBe("Passkey cancelled.");
  expect(accept).not.toHaveBeenCalled();
  await act(async () => form.usePasskey());
  expect(accept).toHaveBeenCalledTimes(1);
});
