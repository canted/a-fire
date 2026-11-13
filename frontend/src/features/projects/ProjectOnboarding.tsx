import type { ReactNode } from "react";
/** Native presentation is deferred; preserve the real screen and permissions. */
export function ProjectOnboarding({ children }: { children: ReactNode; ready: boolean; tour?: boolean }) {
  return <>{children}</>;
}
