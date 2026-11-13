import { SWRConfig, unstable_serialize } from "swr";
import { HomeScreen } from "./HomeScreen";
import { homeFixture } from "../../../.storybook/homeFixture.mjs";

export default { title: "Expo/Home/Tiles", component: HomeScreen };
function Fixture({ tasks = 4, feedback = true, empty = false, rooms = 1, recentReply = false }: { tasks?: number; feedback?: boolean; empty?: boolean; rooms?: number; recentReply?: boolean }) {
  const data = homeFixture(tasks, feedback);
  data.recentRooms = ["Music Workshop", "Print Studio", "Field Notes"].slice(0, rooms).map((name, index) => ({ id: String(7 + index), name, unseenCount: 0 }));
  if (recentReply && data.recentFeedback) {
    data.recentFeedback.activityAt = "2026-11-10T12:00:00Z";
    const saved = data.recentEntries?.[1];
    if (saved) saved.entry = { ...saved.entry, kind: "feedback", source_author_name: "Maya", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: data.recentFeedback.preview }] }] } };
  }
  if (empty) { data.recentRooms = []; data.recentProjects = []; data.recentEntries = []; }
  return <SWRConfig value={{ provider: () => new Map(), isPaused: () => true,
    fallback: { [unstable_serialize(["home", Intl.DateTimeFormat().resolvedOptions().timeZone])]: data },
  }}><HomeScreen /></SWRConfig>;
}
export const FiveTiles = () => <Fixture />;
export const ThreeTiles = () => <Fixture tasks={2} />;
export const OneTask = () => <Fixture tasks={1} feedback={false} />;
export const RoomFallback = () => <Fixture tasks={0} feedback={false} />;
export const ThreeRoomFallback = () => <Fixture tasks={0} feedback={false} rooms={3} />;
export const EmptyHome = () => <Fixture tasks={0} feedback={false} empty />;

export const RecentReply = () => <Fixture recentReply />;
