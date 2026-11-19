import { SWRConfig, unstable_serialize } from "swr";
import { NotificationPreferencesScreen } from "./NotificationPreferencesScreen";

export default { title: "Expo/Notifications/Preferences", component: NotificationPreferencesScreen };
export function Enabled() {
  return <SWRConfig value={{ provider: () => new Map(), isPaused: () => true, fallback: {
    [unstable_serialize(["browser-push", 0])]: { permission: "granted", subscribed: true },
    [unstable_serialize(["notification-preferences"])]: [
      { roomId: 6, roomName: "Upsailing", notificationType: "all" },
      { roomId: 4, roomName: "Music Workshop", notificationType: "entries" },
    ],
  } }}><NotificationPreferencesScreen /></SWRConfig>;
}
