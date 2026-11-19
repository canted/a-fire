import { Button } from "../../components/Button";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { WallMember } from "./wall/WallMember";
import { RoomWall } from "./RoomWall";
import { roomWallMembers, roundResultMembers, type WallMemberModel } from "./wall/wallModel";
import type { WallDetail } from "../../lib/api/walls";
import { layout } from "../../styles/layout";
export default { title: "Expo/Rooms/Wall", component: RoomWall };
const content = { type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text: "A small study of the light across the room." }] }] };
const result: WallDetail = { id: "1", roomId: "2", roundId: "3", title: "Light studies", description: null, publishedAt: "2026-11-02", templateKey: "feedback", entries: [
  { id: "1", entryId: "10", authorName: "Alex", authorAvatarUrl: null, available: true, content, format: "mixed_media", formatData: { title: "Morning light" }, responseCount: 1, responseParticipants: [{ id: 2, username: "Sam" }] },
  { id: "2", entryId: "11", authorName: "Sam", authorAvatarUrl: null, available: true, content, format: "mixed_media", formatData: { title: "Evening light" }, responseCount: 0, responseParticipants: [] },
] };
function Fixture({ members, narrow = false }: { members: WallMemberModel[]; narrow?: boolean }) {
  const [action, setAction] = useState("");
  return <View style={[styles.frame, narrow && styles.narrow]}>
    <RoomWall members={members} emptyMessage="Nothing shared yet." onOpenEntry={entry => setAction(`Open entry ${entry.id}`)} onOpenFeedback={(entry, reply) => setAction(`Open entry ${entry.id}, reply ${reply}`)} />
    <Text accessibilityLiveRegion="polite" style={layout.muted}>{action}</Text>
  </View>;
}
export const Live = () => <Fixture members={roomWallMembers([{ membershipId: "1", userId: "1", username: "Alex", latestEntry: { id: "10", content, createdAt: "2026-11-02", room_statement: "Looking for the quieter parts." } }, { membershipId: "2", userId: "2", username: "Sam", latestEntry: null }])} />;
export const RoundResult = () => <Fixture members={roundResultMembers(result)} />;
export const MobileRoundResult = () => <Fixture members={roundResultMembers(result)} narrow />;
export const Empty = () => <Fixture members={[]} />;
export const UnavailableContribution = () => <Fixture members={roundResultMembers({ ...result, entries: [result.entries[0], { ...result.entries[1], available: false, content: null, entryId: null }] })} />;
const styles = StyleSheet.create({ frame: { padding: 16, width: "100%", maxWidth: 900, alignSelf: "center" }, narrow: { maxWidth: 390 } });

function FooterComparison({ narrow = false }: { narrow?: boolean }) {
  const [action, setAction] = useState("");
  const members = roomWallMembers([
    { membershipId: "1", userId: "1", username: "Alex (you)", latestEntry: { id: "10", content, createdAt: "2026-11-02", formatData: { title: "Morning light" } } },
    { membershipId: "2", userId: "2", username: "Sam", latestEntry: { id: "11", content, createdAt: "2026-11-03", formatData: { title: "Evening light" } } },
  ]);
  return <View style={[styles.frame, narrow && styles.narrow]}>
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      {members.map((member, index) => member.available && <View key={member.id} style={{ flex: 1, minWidth: 0 }}>
        <WallMember artist={member.name} slots={member.slots}
          onOpenEntry={entry => setAction(`Open entry ${entry.id}`)}
          onActions={index === 0 ? entry => setAction(`Open actions for ${entry.id}`) : undefined} />
      </View>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={layout.muted}>{action}</Text>
  </View>;
}
export const OwnerAndMemberFooters = () => <FooterComparison />;
export const MobileOwnerAndMemberFooters = () => <FooterComparison narrow />;

function EarlierUnseenFixture({ narrow = false }: { narrow?: boolean }) { return <Fixture narrow={narrow} members={roomWallMembers([
  { membershipId: "1", userId: "1", username: "Alex", latestEntry: { id: "10", content, createdAt: "2026-11-02" } },
  { membershipId: "2", userId: "2", username: "Maya Chen", latestEntry: { id: "20", content, createdAt: "2026-11-03" } },
], { "9": 4, "20": 2 }, { "9": "1", "20": "2" }, { "9": 1 })} />; }
export const EarlierUnseen = () => <EarlierUnseenFixture />;
export const MobileEarlierUnseen = () => <EarlierUnseenFixture narrow />;

export const UnseenEntryDots = () => <Fixture members={roomWallMembers([
  { membershipId: "1", userId: "1", username: "Alex", latestEntry: { id: "10", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "Unseen work" } } },
  { membershipId: "2", userId: "2", username: "Maya", latestEntry: { id: "20", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "Already viewed" } } },
], { "10": 2 })} />;

function UnseenMobileComparison() {
  const members = roomWallMembers([
    { membershipId: "201", userId: "201", username: "Alex", latestEntry: { id: "201", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "New work" }, replyCount: 0 } },
    { membershipId: "202", userId: "202", username: "Maya", latestEntry: { id: "202", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "Replies to viewed work" }, replyCount: 3 } },
    { membershipId: "203", userId: "203", username: "Theo", latestEntry: { id: "203", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "New work and replies" }, replyCount: 2 } },
    { membershipId: "204", userId: "204", username: "Sam", latestEntry: { id: "204", content, createdAt: "2026-11-15T12:00:00Z", formatData: { title: "Already viewed" }, replyCount: 1 } },
  ], { "201": 1, "202": 2, "203": 3 }, {}, { "201": 1, "203": 1 });
  return <View style={[styles.frame, styles.narrow]}>
    <RoomWall members={members} emptyMessage="Nothing shared yet." onOpenEntry={() => {}} />
    <Button emphasis="link" onPress={() => {}}><View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Text style={layout.text}>All notices</Text><Text style={layout.unseenBadge}>6</Text></View></Button>
  </View>;
}
export const MobileUnseenDates = () => <UnseenMobileComparison />;
