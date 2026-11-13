import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useSession } from "./useSession";
import { projectOnboardingStorage, subscribeProjectOnboarding } from "../lib/roomOnboardingStorage.web";

/** One introduction per account on this device, shared by all Project entry points. */
export function useProjectOnboarding() {
  const { subject } = useSession();
  const userId = subject ? Number(subject) : undefined;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const snapshot = useCallback(() => projectOnboardingStorage.isDismissed(userId), [userId]);
  const dismissed = useSyncExternalStore(subscribeProjectOnboarding, snapshot, () => false);
  const dismiss = useCallback(() => projectOnboardingStorage.dismiss(userId), [userId]);
  return { ready: mounted && Number.isSafeInteger(userId) && userId! > 0, dismissed, dismiss };
}
