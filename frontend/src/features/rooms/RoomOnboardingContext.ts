import { createContext, useContext } from "react";

export const RoomOnboardingContext = createContext<{
  report: (ready: boolean, failed: boolean, empty: boolean, name: string) => void;
  startGuide: () => void;
} | null>(null);
export const useRoomOnboardingPresentation = () => useContext(RoomOnboardingContext);
