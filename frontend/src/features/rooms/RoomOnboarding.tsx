import type { ReactNode } from "react";

/** Native onboarding presentation is deferred with native runtime acceptance. */
export function RoomOnboarding({ children }: { children: ReactNode; roomId: string; active: boolean; failed?: boolean }) { return children; }
