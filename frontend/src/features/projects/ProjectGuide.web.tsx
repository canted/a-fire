import { useEffect, useRef, type ReactNode } from "react";
import { PopupMenu } from "../../components/PopupMenu";
import { GuideContents } from "../auth/GuideContents";
import { useAnchoredGuide } from "../../hooks/useRoomGuide.web";

const steps = [
  { id: "project-piece", title: "Follow your progress", body: "Collect pieces, experiments and notes here. Open a piece to look closer or keep developing it." },
  { id: "project-people", title: "Choose who’s involved", body: "Open Project options, then Project members, to see who has access. Room membership doesn’t give someone access to this Project." },
  { id: "project-share", title: "Share a piece", body: "Open a piece’s options and choose Share with a room. The Room receives its own copy. Later edits in this Project won’t change that copy." },
] as const;

export function ProjectGuide({ children, startRef, enabled = true }: { children: ReactNode; startRef: { current: (() => void) | null }; enabled?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const guide = useAnchoredGuide(root, steps);
  useEffect(() => { if (!enabled) guide.dismiss(); }, [enabled, guide.dismiss]);
  useEffect(() => { startRef.current = guide.start; return () => { startRef.current = null; }; }, [startRef, guide.start]);
  return <div ref={root} style={{ height: "100%", display: "flex", flexDirection: "column" }}>
    {children}
    {guide.step && <PopupMenu key={guide.step.id} mode="guide" open title={guide.step.title} anchor={guide.anchor} width={Math.min(340, (root.current?.clientWidth ?? 390) - 32)} actions={[]} onClose={guide.dismiss}>
      <GuideContents index={guide.index} count={guide.count} body={guide.step.body} onClose={guide.dismiss} onBack={guide.back} onNext={guide.next} />
    </PopupMenu>}
  </div>;
}
