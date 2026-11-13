import { Link } from "expo-router";
import type { Ref } from "react";
import { appRoutes } from "../../lib/appRoutes";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { tokens } from "../../styles/tokens";

/** Deliberately excludes content activity and private moderation details.
 * The caller supplies authorized events, newest first. No reads occur here.
 */
export type { RoomHistoryEvent } from "../../../../types/room-events";
import type { RoomHistoryEvent } from "../../../../types/room-events";
function eventText(event: RoomHistoryEvent): string {
  switch (event.kind) {
    case "room-created": return "Room created";
    case "member-joined": return `${event.member} joined`;
    case "round-started": return `${event.round} started`;
    case "round-ended": return `${event.round} ended`;
    case "round-cancelled": return `${event.round} was cancelled`;
    case "side-room-created": return `Side room ${event.room} was created`;
    case "side-room-archived": return `Side room ${event.room} was archived`;
    case "side-room-reopened": return `Side room ${event.room} reopened`;
    case "access-changed": return `Room changed to ${event.access === "masked" ? "Visit only" : event.access === "closed" ? "Knock only" : "Open"}`;
    case "room-renamed": return `Room renamed from ${event.from} to ${event.to}`;
    case "host-changed": return `${event.host} became the host`;
  }
}
const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export function RoomHistory({ events, openRoundHistory, historyRef, hasMore = false, loading = false, error, loadEarlier, retry }: {
  events: readonly RoomHistoryEvent[];
  openRoundHistory?: () => void;
  historyRef?: Ref<View>;
  hasMore?: boolean;
  loading?: boolean;
  error?: unknown;
  loadEarlier?: () => Promise<unknown>;
  retry?: () => Promise<unknown>;
}) {
  const [expanded, setExpanded] = useState(false);
  const earlierAvailable = events.length > 5 || hasMore;
  const showEarlier = async () => {
    if (error) { await retry?.(); return; }
    if (!expanded) {
      setExpanded(true);
      if (events.length <= 5 && hasMore) await loadEarlier?.();
    } else if (hasMore) await loadEarlier?.();
    else setExpanded(false);
  };
  if (!events.length && !openRoundHistory && !loading && !error) return null;
  return <View style={styles.history}>
    {(expanded ? events : events.slice(0, 5)).map(event => <View key={event.id} style={styles.event}>
      <View style={styles.dateColumn}><Text style={[styles.text, styles.date]}>{dateFormat.format(new Date(event.date))}</Text></View>
      <Text style={[styles.text, styles.description]}>{"roundId" in event ? <><Link href={appRoutes.round(event.roundId) as "/app"} style={styles.link}>{event.round}</Link>{eventText(event).slice(event.round.length)}</> : eventText(event)}</Text>
    </View>)}
    {Boolean(error) && <Text accessibilityRole="alert" style={styles.text}>Could not load Room history.</Text>}
    {loading && events.length === 0 && <Text style={styles.text}>Loading history…</Text>}
    <View style={styles.links}>
    {(earlierAvailable || Boolean(error)) && <Button emphasis="bare" expanded={expanded} disabled={loading}
      style={styles.toggle} onPress={() => void showEarlier().catch(() => {})}>
      <Text style={[styles.text, styles.link]}>{error ? "Retry history" : loading ? "Loading history…" : expanded && !hasMore ? "Show recent history" : "Earlier history"}</Text>
    </Button>}
    {(earlierAvailable || Boolean(error)) && openRoundHistory && <Text accessible={false} style={styles.text}>·</Text>}
    {openRoundHistory && <Button ref={historyRef} emphasis="bare" style={styles.toggle} onPress={openRoundHistory}>
      <Text style={[styles.text, styles.link]}>Round history</Text>
    </Button>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  history: { marginTop: 24, gap: 6, alignItems: "flex-start" },
  text: { fontFamily: "Lato", fontSize: 12, lineHeight: 18, color: tokens.inkMuted },
  event: { flexDirection: "row", alignItems: "flex-start", gap: 8, width: "100%" },
  dateColumn: { width: 84, flexShrink: 0, alignItems: "flex-start" },
  description: { flex: 1, minWidth: 0 },
  date: { lineHeight: 16, color: tokens.muted, backgroundColor: tokens.border, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 },
  links: { flexDirection: "row", alignItems: "center", gap: 12 },
  toggle: { paddingHorizontal: 0, alignSelf: "flex-start" },
  link: { textDecorationLine: "underline" },
});
