/** Presentation state only. Neither dismissal nor arrival intent grants Room access. */
export interface RoomOnboardingStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function scope(userId: number | undefined, roomId: string | undefined): string | null {
  return Number.isSafeInteger(userId) && userId! > 0 && roomId &&
    roomId.length <= 200 && roomId.trim() === roomId && !/\s/.test(roomId)
    ? `${userId}:${encodeURIComponent(roomId)}` : null;
}

export function roomOnboardingKey(userId?: number, roomId?: string): string | null {
  const identity = scope(userId, roomId);
  return identity ? `afire.room-onboarding.v1:${identity}` : null;
}

/** Injected platform storage keeps this owner portable and allows blocked storage. */
export function createRoomOnboardingStore(storage: RoomOnboardingStorage, keyForScope = roomOnboardingKey) {
  const dismissedInMemory = new Set<string>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());
  return {
    isDismissed(userId?: number, roomId?: string): boolean {
      const key = keyForScope(userId, roomId);
      if (!key) return false;
      if (dismissedInMemory.has(key)) return true;
      try { return storage.getItem(key) === "dismissed"; }
      catch { return false; }
    },
    dismiss(userId?: number, roomId?: string): void {
      const key = keyForScope(userId, roomId);
      if (!key) return;
      dismissedInMemory.add(key);
      try { storage.setItem(key, "dismissed"); } catch { /* Retain dismissal for this runtime. */ }
      notify();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    notify,
  };
}

// Tokens never enter device storage, URLs, or authorization decisions.
const inviteIntents = new Set<string>();
const acceptedInvites = new Map<string, { redirect: string; userId: number }>();
const roomArrivals = new Set<string>();
const validToken = (token: string) => Boolean(token && token.length <= 4096 && token.trim() === token);
export function beginInviteIntent(token: string): void {
  if (validToken(token)) inviteIntents.add(token);
}
export function hasInviteIntent(token: string): boolean { return inviteIntents.has(token); }
export function clearInviteIntent(token: string): void { inviteIntents.delete(token); acceptedInvites.delete(token); }
/** Retain an already-accepted result across the canonical authenticated-cache remount. */
export function rememberInviteAcceptance(token: string, redirect: string, userId: number): void {
  if (hasInviteIntent(token) && Number.isSafeInteger(userId) && userId > 0) acceptedInvites.set(token, { redirect, userId });
}
export function getInviteAcceptance(token: string) { return acceptedInvites.get(token); }
export function prepareRoomArrival(userId: number, roomId: string): void {
  const identity = scope(userId, roomId);
  if (identity) roomArrivals.add(identity);
}
export function hasRoomArrival(userId: number, roomId: string): boolean {
  const identity = scope(userId, roomId);
  return identity !== null && roomArrivals.has(identity);
}
export function consumeRoomArrival(userId: number, roomId: string): boolean {
  const identity = scope(userId, roomId);
  return identity !== null && roomArrivals.delete(identity);
}
export function clearRoomArrivals(): void { roomArrivals.clear(); }
