import { useState } from "react";
import { InvitationArrival, type WelcomeTreatment } from "./InvitationArrival.web";
import { RoomGuideExample } from "../rooms/RoomScreen.stories";

export default { title: "Expo/Onboarding/Fire arrival", component: InvitationArrival };

function Preview({ access = false, reduced = false, failure = false, treatment = "warm", arrived = false }: { access?: boolean; reduced?: boolean; failure?: boolean; treatment?: WelcomeTreatment; arrived?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  return <InvitationArrival key={attempt} roomName="Small hours studio" inviter="Maya" needsAccess={access}
    initialStage={arrived ? "room" : "invitation"} welcomeTreatment={treatment} forceReducedMotion={reduced} onReplay={arrived ? undefined : () => setAttempt(value => value + 1)}
    onAccept={async () => { if (failure) throw new Error("Invitation unavailable"); }}
    onVerify={async () => {}}>
    <RoomGuideExample />
  </InvitationArrival>;
}
export const AlreadySignedIn = () => <Preview />;
export const AccessNeeded = () => <Preview access />;
export const ReducedMotion = () => <Preview reduced access />;
export const InvitationUnavailable = () => <Preview failure />;
export const WarmWelcome = () => <Preview access />;
export const BorderedWelcome = () => <Preview access treatment="border" />;
export const DimmedWelcome = () => <Preview access treatment="dimmed" />;
export const FirstRoomVisit = () => <Preview arrived />;
