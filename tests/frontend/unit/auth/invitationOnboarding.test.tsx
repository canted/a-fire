import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  session: { ready: true, signedIn: false, error: null as string | null, subject: undefined as string | undefined },
  invite: vi.fn(), logout: vi.fn(), replace: vi.fn(), dismissed: vi.fn(),
}));
vi.mock("../../../../frontend/node_modules/expo-router", () => ({ useRouter: () => ({ replace: state.replace }) }));
vi.mock("../../../../frontend/src/hooks/useSession", () => ({
  useSession: () => state.session,
  useAuthentication: () => ({ invite: { trigger: state.invite }, logout: { trigger: state.logout } }),
}));
vi.mock("../../../../frontend/src/hooks/useInvitePreview", () => ({
  useInvitePreview: () => ({ data: { single_use_link: true } }),
}));
vi.mock("../../../../frontend/src/lib/roomOnboardingStorage", () => ({
  roomOnboardingStorage: { isDismissed: state.dismissed },
}));
const { act, createElement: h } = await import("../../../../frontend/node_modules/react/index.js");
const { createRoot } = await import("../../../../frontend/node_modules/react-dom/client.js");
const { useInvitationOnboarding } = await import("../../../../frontend/src/hooks/useInvitationOnboarding");
const { beginInviteIntent, clearInviteIntent, clearRoomArrivals, hasRoomArrival,
  rememberInviteAcceptance, getInviteAcceptance } = await import("../../../../frontend/src/lib/roomOnboarding");

const token = "invitation-owner-test-token";
const accessToken = (userId: number) => `header.${btoa(JSON.stringify({ sub: String(userId) }))}.signature`;
const accepted = (userId = 7, roomId = "42") => ({ success: true, accessToken: accessToken(userId), refreshToken: "refresh", redirect: `/app/rooms/${roomId}` });
let root: ReturnType<typeof createRoot> | undefined;
let flow: ReturnType<typeof useInvitationOnboarding>;
async function unmount() {
  if (root) await act(async () => root!.unmount());
  root = undefined;
}
async function mount() {
  const host = document.createElement("div"); document.body.append(host);
  function Harness() { flow = useInvitationOnboarding(token); return null; }
  root = createRoot(host);
  await act(async () => root!.render(h(Harness)));
}
beforeEach(() => {
  state.session = { ready: true, signedIn: false, error: null, subject: undefined };
  state.dismissed.mockReturnValue(false);
});
afterEach(async () => {
  await unmount();
  clearInviteIntent(token);
  clearRoomArrivals();
  document.body.innerHTML = "";
  vi.resetAllMocks();
});

it("hands an accepted invitation across the authenticated-cache remount without accepting it twice", async () => {
  // The authentication mutation records its server result before resetting the session cache.
  state.invite.mockImplementation(async () => {
    const result = accepted();
    rememberInviteAcceptance(token, result.redirect, 7);
    return result;
  });
  await mount();
  await act(async () => { expect(await flow.begin()).toBe("access"); });
  expect(state.invite).not.toHaveBeenCalled();
  await act(async () => { await flow.accept(); });
  expect(state.invite).toHaveBeenCalledTimes(1);
  expect(getInviteAcceptance(token)?.userId).toBe(7);
  await unmount();
  clearRoomArrivals(); // The canonical session reset clears pending presentation state.
  state.session = { ready: true, signedIn: true, error: null, subject: "7" };
  await mount();
  expect(state.invite).toHaveBeenCalledTimes(1);
  expect(flow.destination).toBe("/app/rooms/42");
  expect(hasRoomArrival(7, "42")).toBe(true);
  expect(state.replace).not.toHaveBeenCalled();
  await act(async () => flow.navigate());
  expect(state.replace).toHaveBeenCalledWith("/app/rooms/42");
  expect(getInviteAcceptance(token)).toBeUndefined();
});

it("still accepts the invitation after real sign-in when no accepted result exists", async () => {
  beginInviteIntent(token);
  state.session = { ready: true, signedIn: true, error: null, subject: "7" };
  state.invite.mockResolvedValue(accepted());
  await mount();
  expect(state.invite).toHaveBeenCalledWith(token);
  expect(state.invite).toHaveBeenCalledTimes(1);
  expect(flow.destination).toBe("/app/rooms/42");
  expect(hasRoomArrival(7, "42")).toBe(true);
});

it("leaves destination and Room arrival unset when invitation acceptance fails", async () => {
  beginInviteIntent(token);
  state.session = { ready: true, signedIn: true, error: null, subject: "7" };
  state.invite.mockRejectedValue(new Error("This invitation has expired."));
  await mount();
  expect(state.invite).toHaveBeenCalledWith(token);
  expect(flow.error).toBe("This invitation has expired.");
  expect(flow.destination).toBeUndefined();
  expect(hasRoomArrival(7, "42")).toBe(false);
  await act(async () => flow.navigate());
  expect(state.replace).not.toHaveBeenCalled();
});

it("does not reuse another account's accepted redirect", async () => {
  beginInviteIntent(token);
  rememberInviteAcceptance(token, "/app/rooms/42", 7);
  state.session = { ready: true, signedIn: true, error: null, subject: "8" };
  state.invite.mockRejectedValue(new Error("Sign in with the email this invitation was sent to."));
  await mount();
  expect(state.invite).toHaveBeenCalledWith(token);
  expect(flow.destination).toBeUndefined();
  expect(hasRoomArrival(7, "42")).toBe(false);
  expect(hasRoomArrival(8, "42")).toBe(false);
  expect(state.replace).not.toHaveBeenCalled();
});

it("uses the accepted destination for a returning member whose Room welcome was dismissed", async () => {
  beginInviteIntent(token);
  rememberInviteAcceptance(token, "/app/rooms/42", 7);
  state.session = { ready: true, signedIn: true, error: null, subject: "7" };
  state.dismissed.mockReturnValue(true);
  await mount();
  expect(state.invite).not.toHaveBeenCalled();
  expect(state.replace).toHaveBeenCalledWith("/app/rooms/42");
  expect(hasRoomArrival(7, "42")).toBe(false);
  expect(getInviteAcceptance(token)).toBeUndefined();
});
