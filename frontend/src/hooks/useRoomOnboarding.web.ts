import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { roomOnboardingKey } from "../lib/roomOnboarding";
import { roomOnboardingStorage, subscribeRoomOnboarding } from "../lib/roomOnboardingStorage";

export function useRoomOnboarding(userId?: number) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const getSnapshot = useCallback(() => roomOnboardingStorage.isDismissed(userId), [userId]);
  const dismissed = useSyncExternalStore(subscribeRoomOnboarding, getSnapshot, () => false);
  const dismiss = useCallback(() => roomOnboardingStorage.dismiss(userId), [userId]);
  return { ready: mounted && roomOnboardingKey(userId) !== null, dismissed, dismiss };
}
