import { createRoomOnboardingStore } from "./roomOnboarding";

// Native welcome presentation is deferred; no persistent native storage is claimed.
export const roomOnboardingStorage = createRoomOnboardingStore({
  getItem: () => null,
  setItem: () => {},
});
export const subscribeRoomOnboarding = roomOnboardingStorage.subscribe;
