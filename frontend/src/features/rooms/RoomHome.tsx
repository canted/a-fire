import { RoomHistory, type RoomHistoryEvent } from "./RoomHistory";
import { RoomLoading } from "./RoomLoading";
import { useRef, type Ref } from "react";
import { type ScrollView, ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { PageScrollView } from "../../components/PageScrollView";
import { Button } from "../../components/Button";
import { RoomWall } from "./RoomWall";
import { roomWallMembers } from "./wall/wallModel";
import { CurrentRound } from "../rounds/RoomRoundsScreen";
import type { useRoomHome } from "../../hooks/useRoomHome";
import type { WallProcessEntry } from "./wall/selectWallProcess";
import { layout } from "../../styles/layout";

const reportActions = () => {};
export function RoomRoundContext({ query, compact = false }: { query: ReturnType<typeof useRoomHome>; compact?: boolean }) {
  const failedQuery = query.room.error ? query.room : query.rounds.error ? query.rounds : undefined;
  if (failedQuery) return <View style={layout.section}>
    <Text accessibilityRole="alert" style={layout.muted}>Could not load current rounds.</Text>
    <Button emphasis="link" onPress={() => void failedQuery.mutate().catch(() => {})}>Retry rounds</Button>
  </View>;
  if (query.room.isLoading || query.rounds.isLoading) return <ActivityIndicator accessibilityLabel="Loading rounds" />;
  return <>{query.current.map(round => <CurrentRound key={round.id} round={round} participation={query.participation} reportActions={reportActions} compact={compact} />)}</>;
}
/** Approved paired-row presentation, driven by authorized room snapshots. */
export function RoomHome({ query, openEntry, openHistory, historyRef, hasHistory = true, openUnseen, onGuide, historyEvents }: {
  historyEvents?: readonly RoomHistoryEvent[];
  onGuide?: () => void;
  query: ReturnType<typeof useRoomHome>;
  openEntry: (entry: WallProcessEntry, reply?: string) => void;
  openHistory: () => void;
  historyRef?: Ref<View>;
  hasHistory?: boolean;
  openUnseen?: (entryIds: string[]) => void;
}) {
  const scroll = useRef<ScrollView>(null);
  const restore = useRef(true);
  const initialPosition = useRef(query.position.data ?? 0);
  const home = !query.home.error && !query.room.error ? query.home.data : undefined;
  const members = home?.members ?? [];
  const wallMembers = roomWallMembers(members, home?.unseenEntries);
  const visibleEntries = new Set(wallMembers.flatMap(member => member.available ? member.slots.filter(slot => slot.kind === "entry").map(slot => slot.entry.id) : []));
  const earlier = Object.entries(home?.unseenEntries ?? {}).filter(([id, count]) => count > 0 && !visibleEntries.has(id));
  const earlierCount = earlier.reduce((total, [, count]) => total + count, 0);
  if (!home && !query.home.error && !query.room.error) {
    // A receipt invalidates retained Room snapshots; restore this screen's
    // last reading position after its fresh snapshot arrives.
    restore.current = true;
    initialPosition.current = query.position.data ?? 0;
    return <RoomLoading />;
  }
  return <PageScrollView ref={scroll} contentContainerStyle={styles.content}
    scrollEventThrottle={100}
    onScroll={event => { if (!restore.current) void query.position.mutate(event.nativeEvent.contentOffset.y, { revalidate: false }); }}
    onContentSizeChange={(_, height) => {
      if (home && restore.current && height > 0) {
        scroll.current?.scrollTo({ y: initialPosition.current, animated: false });
        restore.current = false;
      }
    }}>
    <RoomRoundContext query={query} />
    {(query.home.error || query.room.error) && <View style={layout.section}>
      <Text accessibilityRole="alert" style={layout.text}>Could not load this Room.</Text>
      <Button onPress={() => void Promise.allSettled([query.home.mutate(), query.room.mutate()])}>Try again</Button>
    </View>}
    {home && <RoomWall roomId={home.roomId} members={wallMembers}
      emptyMessage="Nothing shared yet."
      onOpenEntry={openEntry} onOpenFeedback={(entry, reply) => openEntry(entry, reply)} />}
    {earlierCount > 0 && openUnseen && <Button emphasis="link" accessibilityLabel={`${earlierCount} other unseen`} onPress={() => openUnseen(earlier.map(([id]) => id))}>
      <Text style={layout.unseenReplyPill}>{earlierCount} other unseen</Text>
    </Button>}
    {onGuide && <Button emphasis="link" onPress={onGuide}>Room guide</Button>}
    {home && <RoomHistory key={home.roomId} events={historyEvents ?? query.eventHistory?.events ?? []}
      hasMore={query.eventHistory?.hasMore} loading={query.eventHistory?.loading} error={query.eventHistory?.error}
      loadEarlier={query.eventHistory?.loadEarlier} retry={query.eventHistory?.retry} openRoundHistory={hasHistory ? openHistory : undefined} historyRef={historyRef} />}
  </PageScrollView>;
}
const styles = StyleSheet.create({
  content: { gap: 24, paddingTop: 12 },
});
