import { useRef, type ReactNode } from "react";
import { useProjectOnboarding } from "../../hooks/useProjectOnboarding.web";
import { ProjectGuide } from "./ProjectGuide.web";
import { ProjectIntroduction } from "./ProjectIntroduction";

export function ProjectOnboarding({ children, ready, tour = false }: { children: ReactNode; ready: boolean; tour?: boolean }) {
  const onboarding = useProjectOnboarding();
  const guide = useRef<(() => void) | null>(null);
  const start = () => { onboarding.dismiss(); guide.current?.(); };
  return <ProjectGuide startRef={guide} enabled={ready && tour}>
    {children}
    <ProjectIntroduction open={ready && onboarding.ready && !onboarding.dismissed} onClose={onboarding.dismiss}
      onTour={tour ? start : undefined} />
  </ProjectGuide>;
}
