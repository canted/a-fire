import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { roomOnboardingKey } from "../lib/roomOnboarding";
import { roomOnboardingStorage, subscribeRoomOnboarding } from "../lib/roomOnboardingStorage";

export function useRoomOnboarding(userId?: number, roomId?: string) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const getSnapshot = useCallback(() => roomOnboardingStorage.isDismissed(userId, roomId), [userId, roomId]);
  const dismissed = useSyncExternalStore(subscribeRoomOnboarding, getSnapshot, () => false);
  const dismiss = useCallback(() => roomOnboardingStorage.dismiss(userId, roomId), [userId, roomId]);
  return { ready: mounted && roomOnboardingKey(userId, roomId) !== null, dismissed, dismiss };
}
