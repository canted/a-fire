import { createRoomOnboardingStore } from "./roomOnboarding";

export const roomOnboardingStorage = createRoomOnboardingStore({
  getItem: key => typeof window === "undefined" ? null : window.localStorage.getItem(key),
  setItem: (key, value) => { if (typeof window !== "undefined") window.localStorage.setItem(key, value); },
});

export function subscribeRoomOnboarding(listener: () => void) {
  return subscribeStorage(roomOnboardingStorage, "afire.room-onboarding.v1:", listener);
}

export const projectOnboardingStorage = createRoomOnboardingStore({
  getItem: key => typeof window === "undefined" ? null : window.localStorage.getItem(key),
  setItem: (key, value) => { if (typeof window !== "undefined") window.localStorage.setItem(key, value); },
}, userId => Number.isSafeInteger(userId) && userId! > 0 ? `afire.project-introduction.v1:${userId}` : null);

export function subscribeProjectOnboarding(listener: () => void) {
  return subscribeStorage(projectOnboardingStorage, "afire.project-introduction.v1:", listener);
}

function subscribeStorage(store: typeof roomOnboardingStorage, prefix: string, listener: () => void) {
  const unsubscribe = store.subscribe(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(prefix)) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => { unsubscribe(); window.removeEventListener("storage", onStorage); };
}
