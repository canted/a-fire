import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { useSession } from "../../hooks/useSession";
import { useRoomOnboarding } from "../../hooks/useRoomOnboarding";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { consumeRoomArrival, hasRoomArrival } from "../../lib/roomOnboarding";
import { InvitationArrival } from "../auth/InvitationArrival.web";
import { RoomOnboardingContext } from "./RoomOnboardingContext";

/** Holds the authorized destination under yellow until its real Room home is ready. */
export function RoomOnboarding({ children, roomId, active, failed = false }: {
  children: ReactNode; roomId: string; active: boolean; failed?: boolean;
}) {
  const { subject } = useSession();
  const userId = subject ? Number(subject) : undefined;
  const onboarding = useRoomOnboarding(userId, roomId);
  const navigation = useRoomNavigation();
  const [arrival] = useState(() => Boolean(userId && hasRoomArrival(userId, roomId)));
  const [content, setContent] = useState({ ready: false, failed: false, empty: false, name: "" });
  const guideRef = useRef<(() => void) | null>(null);
  const report = useCallback((ready: boolean, error: boolean, empty: boolean, name: string) => {
    setContent(previous => previous.ready === ready && previous.failed === error && previous.empty === empty && previous.name === name
      ? previous : { ready, failed: error, empty, name });
  }, []);
  const context = useMemo(() => ({ report, startGuide: () => guideRef.current?.() }), [report]);
  const complete = useCallback(() => { if (userId) consumeRoomArrival(userId, roomId); }, [userId, roomId]);
  return <RoomOnboardingContext.Provider value={context}>
    <InvitationArrival initialStage={arrival ? "covered" : "room"} roomName={content.name || "the Room"} inviter=""
      roomReady={failed || content.failed || content.ready} onEntered={complete}
      onCancelArrival={() => { complete(); navigation.home(); }}
      showWelcome={active && content.ready && !failed && !content.failed && onboarding.ready && !onboarding.dismissed}
      onDismissWelcome={onboarding.dismiss} guideRef={guideRef} guideEnabled={active && content.ready && !content.failed && !failed}
      welcomeMessage={content.empty ? "This Room is just getting started. Everyone has a place on the Wall for their work and selected feedback. Chat is here for the conversation in between." : undefined}
      onAccept={async () => {}}>
      {children}
    </InvitationArrival>
  </RoomOnboardingContext.Provider>;
}
