import { StyleSheet } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Button } from "../../components/Button";
import { ObjectName } from "../../components/ObjectIdentity";
import { RoomIcon } from "../../components/RoomIcon";
import { tokens } from "../../styles/tokens";
import type { HomeOverview } from "../../lib/api/home";

/** The existing Room cover treatment also represents activity outside an active Round. */
export function HomeRoomTile({ room, featured, onPress }: { room: HomeOverview["recentRooms"][number]; featured: boolean; onPress: () => void }) {
  return <Button emphasis="ghost" accessibilityLabel={room.name} style={styles.tile} onPress={onPress}>
    <RoomIcon name={room.name} avatarUrl={room.avatarUrl} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} />
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs><LinearGradient id={`shade-${room.id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="black" stopOpacity={0} /><Stop offset="1" stopColor="black" stopOpacity={0.85} /></LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={`url(#shade-${room.id})`} />
    </Svg>
    <ObjectName size={featured ? "navigation" : "standard"} numberOfLines={2} style={[styles.title, !featured && styles.smallTitle]}>{room.name}</ObjectName>
  </Button>;
}
const styles = StyleSheet.create({
  tile: { width: "100%", height: "100%", minHeight: 0, borderRadius: 4, flexShrink: 0, paddingHorizontal: 12, paddingVertical: 12, justifyContent: "flex-end", alignItems: "flex-start", overflow: "hidden" },
  title: { color: tokens.paper, fontSize: 20, lineHeight: 22 },
  smallTitle: { fontSize: 15, lineHeight: 18 },
});
