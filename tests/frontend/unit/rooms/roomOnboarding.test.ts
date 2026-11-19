import { afterEach, describe, expect, it, vi } from "vitest";
import {
  beginInviteIntent, clearInviteIntent, clearRoomArrivals, consumeRoomArrival,
  createRoomOnboardingStore, hasInviteIntent, hasRoomArrival, prepareRoomArrival,
  rememberInviteAcceptance, getInviteAcceptance,
} from "../../../../frontend/src/lib/roomOnboarding";

afterEach(() => { clearRoomArrivals(); clearInviteIntent("invite-token"); });

it("retains only a successful pending acceptance across the authenticated cache reset", () => {
  rememberInviteAcceptance("invite-token", "/app/rooms/7", 1);
  expect(getInviteAcceptance("invite-token")).toBeUndefined();
  beginInviteIntent("invite-token");
  rememberInviteAcceptance("invite-token", "/app/rooms/7", 1);
  clearRoomArrivals();
  expect(getInviteAcceptance("invite-token")).toEqual({ redirect: "/app/rooms/7", userId: 1 });
  clearInviteIntent("invite-token");
  expect(getInviteAcceptance("invite-token")).toBeUndefined();
});

describe("Room welcome dismissal", () => {
  it("persists a versioned dismissal across Rooms for its account", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); } };
    const store = createRoomOnboardingStore(storage);
    store.dismiss(1);
    const reopened = createRoomOnboardingStore(storage);
    expect(reopened.isDismissed(1)).toBe(true);
    expect(reopened.isDismissed(2)).toBe(false);
    expect([...data.keys()]).toEqual(["afire.room-onboarding.v1:1"]);
  });

  it("retains dismissal and notifies subscribers when device storage is blocked", () => {
    const store = createRoomOnboardingStore({ getItem: () => { throw Error("blocked"); },
      setItem: () => { throw Error("blocked"); } });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.isDismissed(1)).toBe(false);
    store.dismiss(1);
    expect(store.isDismissed(1)).toBe(true);
    expect(store.isDismissed(2)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.dismiss(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not store unscoped or malformed identities", () => {
    const setItem = vi.fn();
    const store = createRoomOnboardingStore({ getItem: () => null, setItem });
    for (const userId of [undefined, 0, -1, NaN, 1.5]) store.dismiss(userId);
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe("ephemeral onboarding intent", () => {
  it("keeps invite intent separate from Room arrivals and dismissal", () => {
    beginInviteIntent("invite-token");
    expect(hasInviteIntent("invite-token")).toBe(true);
    expect(hasInviteIntent("other-token")).toBe(false);
    expect(hasRoomArrival(1, "room-a")).toBe(false);
    clearInviteIntent("invite-token");
    expect(hasInviteIntent("invite-token")).toBe(false);
  });

  it("consumes a pending arrival once, scoped to the authenticated account and Room", () => {
    prepareRoomArrival(1, "room-a");
    expect(hasRoomArrival(1, "room-a")).toBe(true);
    expect(consumeRoomArrival(2, "room-a")).toBe(false);
    expect(consumeRoomArrival(1, "room-b")).toBe(false);
    expect(consumeRoomArrival(1, "room-a")).toBe(true);
    expect(consumeRoomArrival(1, "room-a")).toBe(false);
  });

  it("clears pending arrivals and ignores invalid identities", () => {
    prepareRoomArrival(0, "room-a");
    expect(hasRoomArrival(0, "room-a")).toBe(false);
    prepareRoomArrival(1, "room-a");
    clearRoomArrivals();
    expect(hasRoomArrival(1, "room-a")).toBe(false);
    beginInviteIntent("");
    expect(hasInviteIntent("")).toBe(false);
  });
});

it("honors an earlier individual Room dismissal without affecting other accounts or Projects", async () => {
  const { roomOnboardingStorage, projectOnboardingStorage } = await import("../../../../frontend/src/lib/roomOnboardingStorage.web");
  localStorage.setItem("afire.room-onboarding.v1:110:7", "dismissed");
  expect(roomOnboardingStorage.isDismissed(11)).toBe(false);
  expect(roomOnboardingStorage.isDismissed(110)).toBe(true);
  expect(localStorage.getItem("afire.room-onboarding.v1:110")).toBe("dismissed");
  expect(projectOnboardingStorage.isDismissed(110)).toBe(false);
});
