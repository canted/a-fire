import type { InvitationTreatment, InvitationPalette, InvitationIcon } from "./HomeInvitationTile";
import { SWRConfig, unstable_serialize } from "swr";
import { HomeScreen } from "./HomeScreen";
import { homeFixture } from "../../../.storybook/homeFixture.mjs";

export default { title: "Expo/Home/Tiles", component: HomeScreen };
function Fixture({ tasks = 4, feedback = true, empty = false, rooms = 1, recentReply = false, invitations = 0, oldInvitations = false, invitationTreatment = "ember", invitationPalette = "mint", invitationIcon = "envelopeOpen" }: { tasks?: number; feedback?: boolean; empty?: boolean; rooms?: number; recentReply?: boolean; invitations?: number; oldInvitations?: boolean; invitationTreatment?: InvitationTreatment; invitationPalette?: InvitationPalette; invitationIcon?: InvitationIcon }) {
  const data = homeFixture(tasks, feedback);
  data.recentRooms = ["Music Workshop", "Print Studio", "Field Notes"].slice(0, rooms).map((name, index) => ({ id: String(7 + index), name, unseenCount: 0 }));
  if (recentReply && data.recentFeedback) {
    data.recentFeedback.activityAt = "2026-11-10T12:00:00Z";
    const saved = data.recentEntries?.[1];
    if (saved) saved.entry = { ...saved.entry, kind: "feedback", source_author_name: "Maya", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: data.recentFeedback.preview }] }] } };
  }
  if (empty) { data.recentRooms = []; data.recentProjects = []; data.recentEntries = []; }
  return <SWRConfig value={{ provider: () => new Map(), isPaused: () => true,
    fallback: { [unstable_serialize(["home", Intl.DateTimeFormat().resolvedOptions().timeZone])]: data,
      "incoming-room-invitations": { invitations: Array.from({ length: invitations }, (_, index) => ({ id: String(index + 1), kind: "member", roomId: 50 + index, roomName: "Upsailing", inviterName: "Maya", createdAt: oldInvitations ? "2000-01-01" : "2099-01-01" })) },
    },
  }}><HomeScreen invitationTreatment={invitationTreatment} invitationPalette={invitationPalette} invitationIcon={invitationIcon} /></SWRConfig>;
}
export const FiveTiles = () => <Fixture />;
export const ThreeTiles = () => <Fixture tasks={2} />;
export const OneTask = () => <Fixture tasks={1} feedback={false} />;
export const RoomFallback = () => <Fixture tasks={0} feedback={false} />;
export const ThreeRoomFallback = () => <Fixture tasks={0} feedback={false} rooms={3} />;
export const EmptyHome = () => <Fixture tasks={0} feedback={false} empty />;

export const RecentReply = () => <Fixture recentReply />;
export const PendingInvitations = () => <Fixture invitations={2} />;
export const InvitationsAfterRecentActivity = () => <Fixture invitations={2} oldInvitations />;
export const InvitationsWithoutRooms = () => <Fixture invitations={2} tasks={0} feedback={false} rooms={0} />;

export const InvitationsWarm = () => <Fixture invitations={2} invitationTreatment="warm" />;
export const InvitationsPostcard = () => <Fixture invitations={2} invitationTreatment="postcard" />;
export const InvitationsNight = () => <Fixture invitations={2} invitationTreatment="night" />;
export const InvitationsCompact = () => <Fixture invitations={2} tasks={4} feedback={false} oldInvitations />;
export const InvitationsEmber = () => <Fixture invitations={2} invitationTreatment="ember" />;
export const InvitationsPeach = () => <Fixture invitations={2} invitationTreatment="peach" />;
export const InvitationsLagoon = () => <Fixture invitations={2} invitationTreatment="lagoon" />;

export const EmberEnvelope = () => <Fixture invitations={2} invitationPalette="ember" invitationIcon="envelopeOpen" />;
export const RoseDoor = () => <Fixture invitations={2} invitationPalette="rose" invitationIcon="doorOpen" />;
export const MintTicket = () => <Fixture invitations={2} invitationPalette="mint" invitationIcon="ticket" />;
export const LilacWelcome = () => <Fixture invitations={2} invitationPalette="lilac" invitationIcon="handWaving" />;

export const GreenMint = () => <Fixture invitations={2} invitationPalette="mint" />;
export const GreenMeadow = () => <Fixture invitations={2} invitationPalette="meadow" />;
export const GreenCitron = () => <Fixture invitations={2} invitationPalette="citron" />;
export const GreenLime = () => <Fixture invitations={2} invitationPalette="lime" />;
