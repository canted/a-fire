import { DocumentContent } from "./DocumentContent";
import { entryContentAfterRichBodyEdit } from "../../lib/materialNodes";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View, type TextInput } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { Input } from "../../components/Input";
import { AuthorStripe } from "../rooms/AuthorStripe";
import { UserIdentityName } from "../../components/UserIdentity";
import { AudioTimelineCommentMarker } from "./AudioTimelineCommentMarker";
import { RoomIdentityChip } from "../rooms/RoomIdentityChip";
import { PopupMenu } from "../../components/PopupMenu";
import { useAudioPlayback } from "../../hooks/useAudioPlayback";
import { formatAudioTimestamp } from "../../lib/audioTimestamp";
import type { TiptapNode } from "../../lib/tiptap";
import { DocumentMedia } from "./DocumentMedia";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export type AudioTimelineMessage = {
  id: string; assetId: string; seconds: number; author: string; username?: string; avatarUrl?: string | null; body: string; revision?: number; canEdit?: boolean; content?: import("../../lib/tiptap").TiptapDoc;
};
export type AudioTimelineDiscussionProps = {
  messages: readonly AudioTimelineMessage[];
  audience: string;
  room?: { id: number; name: string; avatarUrl?: string | null };
  onComposeVisible?: () => void;
  onNavigate?: () => void;
  treatment?: "pins" | "rail";
  onEdit?: (id: string, body: string, revision?: number) => Promise<void>;
  onDelete?: (id: string, revision?: number) => Promise<void>;
  onAdd?: (message: { assetId: string; seconds: number; body: string }) => Promise<void>;
};

/** Viewer presentation only; the caller supplies authorized messages and the mutation. */
export function AudioTimelineDiscussion({ node, duration, messages, audience, room, onAdd, onEdit, onDelete, onComposeVisible, onNavigate }: AudioTimelineDiscussionProps & {
  node: TiptapNode; duration: number;
}) {
  const playback = useAudioPlayback();
  const assetId = String(node.attrs?.audioAssetId ?? "");
  const [markerWidth, setMarkerWidth] = useState(320);
  const [selected, setSelected] = useState<string>();
  const [at, setAt] = useState<number>();
  const [editing, setEditing] = useState<{ id: string; revision?: number }>();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const anchors = useRef(new Map<string, View>());
  const anchor = useRef<View | null>(null);
  const input = useRef<TextInput>(null);
  const sending = useRef(false);
  useEffect(() => {
    if (at === undefined) return;
    const frame = requestAnimationFrame(() => { input.current?.focus(); onComposeVisible?.(); });
    return () => cancelAnimationFrame(frame);
  }, [at, editing, onComposeVisible]);
  const rows = useMemo(() => messages.filter(message => message.assetId === assetId && Number.isFinite(message.seconds) && message.seconds >= 0 && message.seconds <= duration)
    .slice().sort((a, b) => a.seconds - b.seconds), [messages, assetId, duration]);
  // Keep every comment independent; stagger close targets instead of combining them.
  const { laneEnds, markersWithLanes } = useMemo(() => {
    const laneEnds: number[] = [];
    const markersWithLanes = rows.map(message => {
      const x = message.seconds / Math.max(1, duration) * markerWidth;
      let lane = laneEnds.findIndex(end => x - end >= 20);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = x;
      return { message, lane };
    });
    return { laneEnds, markersWithLanes };
  }, [rows, markerWidth]);
  const positions = useMemo(() => rows.map(message => message.seconds / Math.max(1, duration)), [rows, duration]);
  const starts = useMemo(() => markersWithLanes.map(({ lane }) => lane * 18 / 220), [markersWithLanes]);
  const seek = (seconds: number) => {
    if (playback.targetId === assetId) playback.seek(seconds);
    else void playback.play(assetId, { startAt: seconds, audioNodeId: typeof node.attrs?.nodeId === "string" ? node.attrs.nodeId : undefined });
  };
  const choose = (message: AudioTimelineMessage) => {
    anchor.current = anchors.current.get(message.id) ?? null;
    setSelected(message.id); seek(message.seconds);
  };
  const selectedMessage = rows.find(message => message.id === selected);
  const begin = () => {
    playback.pause();
    setEditing(undefined);
    setAt(playback.targetId === assetId ? playback.position : 0);
    setError(undefined);
    input.current?.focus();
  };
  const send = async () => {
    if (sending.current || busy || at === undefined || !body.trim() || !onAdd) return;
    sending.current = true; setBusy(true); setError(undefined);
    try { if (editing && onEdit) await onEdit(editing.id, body.trim(), editing.revision); else await onAdd({ assetId, seconds: at, body: body.trim() }); setBody(""); setAt(undefined); setEditing(undefined); }
    catch { setError("Could not save your comment. Try again."); }
    finally { sending.current = false; setBusy(false); }
  };
  const previewLayers = useMemo(() => new Map(rows.filter(message => message.body.trim())
    .map((message, index) => [message.id, index + 1])), [rows]);
  const showPreviews = playback.targetId === assetId && playback.playing && !playback.loading && !selected && at === undefined;
  const markers = (viewportWidth: number, worldWidth: number) => {
    const previewWidth = Math.max(20, viewportWidth / 2);
    // The marker starts 10px before its timestamp. Its right edge, rather than
    // a timer or a following comment, determines when the playhead exits it.
    const previewSeconds = Math.max(2, (previewWidth - 10) * duration / Math.max(1, worldWidth));
    return <View onLayout={event => setMarkerWidth(event.nativeEvent.layout.width)} pointerEvents="box-none" style={styles.markers}>
      {markersWithLanes.map(({ message, lane }) => {
        const layer = previewLayers.get(message.id);
        const expanded = Boolean(showPreviews && layer && message.seconds <= playback.position && playback.position < message.seconds + previewSeconds);
        return <View key={message.id} style={[styles.markerPosition, { left: `${message.seconds / Math.max(1, duration) * 100}%`, top: lane * 18 - 10 }, expanded && { zIndex: layer }]}>
          <AudioTimelineCommentMarker expanded={expanded} previewWidth={previewWidth}
            text={message.body} username={message.username ?? message.author} avatarUrl={message.avatarUrl}
            label={`1 comment at ${formatAudioTimestamp(message.seconds)}. ${message.author}: ${message.body}`}
            anchor={view => { if (view) anchors.current.set(message.id, view); else anchors.current.delete(message.id); }}
            hitSlop={laneEnds.length === 1 ? 12 : 0} selected={message.id === selected} onPress={() => choose(message)} />
        </View>;
      })}
    </View>;
  };
  const roomChip = room ? <RoomIdentityChip name={room.name} avatarUrl={room.avatarUrl} href={`/app/rooms/${room.id}`} onPress={onNavigate} accessibilityLabel={`Open ${room.name}`} /> : null;
  return <View style={styles.discussion}>
    <DocumentMedia node={node} expanded audioTimelineAction={onAdd ? <Button size="icon" shape="circle" emphasis="bare" style={styles.commentControl}
      accessibilityLabel={`Comment at ${formatAudioTimestamp(playback.targetId === assetId ? playback.position : 0)}`} onPress={begin} disabled={busy}>
      <Icon name="replyPencil" size={24} />
    </Button> : undefined} audioTimeline={markers} audioTimelinePositions={positions} audioTimelineStarts={starts} />
    <View style={styles.sectionHeading}>
      <View style={layout.grow}>{at === undefined && roomChip}</View>
    </View>
    {error && at === undefined && <Text accessibilityRole="alert" style={layout.text}>{error}</Text>}
    {at !== undefined && <View style={styles.compose}>
      <Text style={layout.text}>{editing ? "Edit comment" : "Comment"} at {formatAudioTimestamp(at)}</Text>
      <Input style={styles.commentInput} ref={input} autoFocus multiline accessibilityLabel="Comment on audio" placeholder="What do you hear?" value={body} onChangeText={setBody} editable={!busy} />
      {room ? <View style={styles.audience}><Text style={styles.audienceText}>Also shared in</Text>{roomChip}</View>
        : <Text style={styles.audienceText}>{audience}</Text>}
      {error && <Text accessibilityRole="alert" style={layout.text}>{error}</Text>}
      <View style={styles.composeActions}><Button emphasis="bare" disabled={busy} onPress={() => { setAt(undefined); setBody(""); }}>Cancel</Button><Button shape="pill" disabled={busy || !body.trim()} onPress={() => void send()}>{busy ? "Saving…" : "Save comment"}</Button></View>
    </View>}
    <PopupMenu mode="menu" open={Boolean(selectedMessage)} anchor={anchor} width={300}
      title={`Comments at ${formatAudioTimestamp(selectedMessage?.seconds ?? 0)}`} onClose={() => setSelected(undefined)}
      actions={[...(selectedMessage ? [selectedMessage] : []).map(message => ({ id: message.id,
        label: `${message.author} at ${formatAudioTimestamp(message.seconds)}: ${message.body}`,
        onSelect: () => seek(message.seconds),
        content: <View style={styles.message}>
          <AuthorStripe name={message.author} avatarUrl={message.avatarUrl} />
          <View style={styles.messageCopy}>
            <UserIdentityName username={message.author} />
            <Text style={layout.text}>{message.body}</Text>
            {message.content && <DocumentContent interactive={false} content={entryContentAfterRichBodyEdit(message.content, { type: "doc", content: [] })} />}
          </View>
        </View>,
      })), ...(selectedMessage?.canEdit && onEdit ? [{ id: "edit", label: "Edit comment", onSelect: () => {
        playback.pause(); setEditing({ id: selectedMessage.id, revision: selectedMessage.revision }); setBody(selectedMessage.body); setAt(selectedMessage.seconds); setSelected(undefined); setError(undefined);
      } }] : []), ...(selectedMessage?.canEdit && onDelete ? [{ id: "delete", label: "Delete comment", disabled: busy, onSelect: () => {
        const message = selectedMessage; setSelected(undefined); setBusy(true); setError(undefined);
        void onDelete(message.id, message.revision).catch(() => setError("Could not delete this comment. Try again.")).finally(() => setBusy(false));
      } }] : [])]} />
  </View>;
}
const styles = StyleSheet.create({
  commentControl: { width: 48, minWidth: 48, height: 48, backgroundColor: "transparent" },
  commentInput: { backgroundColor: tokens.raisedSurface },
  audience: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  audienceText: { fontFamily: "Lato", fontSize: 12, lineHeight: 16, color: tokens.inkMuted },
  discussion: { gap: 16 },
  markers: { position: "absolute", top: 0, width: "100%", height: 220, zIndex: 2 },
  markerPosition: { position: "absolute", top: 0, marginLeft: -10 },
  sectionHeading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  compose: { gap: 12, padding: 16, backgroundColor: tokens.surface, borderRadius: 12 },
  composeActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  message: { flexDirection: "row", gap: 8, flex: 1 },
  messageCopy: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 4 },
});
