import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { useAudioComments } from "../../hooks/useAudioComments";
import { useMediaAsset } from "../../hooks/useMediaSource";
import type { TiptapNode } from "../../lib/tiptap";
import { DocumentMedia } from "./DocumentMedia";
import { AudioTimelineDiscussion } from "./AudioTimelineDiscussion";
import { layout } from "../../styles/layout";
export function PersistedAudioDiscussion({ entryId, node, onComposeVisible, onNavigate }: { entryId: number; node: TiptapNode; onComposeVisible?: () => void; onNavigate?: () => void }) {
  const assetId = Number(node.attrs?.audioAssetId);
  const comments = useAudioComments(entryId, assetId);
  const asset = useMediaAsset("audio", assetId);
  if (comments.error) return <View><DocumentMedia node={node} expanded /><Text style={layout.text}>Could not load audio comments.</Text><Button onPress={() => { void comments.mutate(); }}>Try again</Button></View>;
  if (!comments.data || !asset.data) return <View><DocumentMedia node={node} expanded /><ActivityIndicator accessibilityLabel="Loading audio comments" /></View>;
  return <AudioTimelineDiscussion node={node} duration={(asset.data.duration_ms ?? 0) / 1000} messages={comments.data.comments} onComposeVisible={onComposeVisible} onNavigate={onNavigate}
    audience={comments.data.room ? "shared in room" : "Only you"} room={comments.data.room ? { id: comments.data.room.id, name: comments.data.room.name || "Room" } : undefined}
    onAdd={comments.data.canAdd ? async ({ seconds, body }) => { await comments.write({ seconds, body }); } : undefined}
    onEdit={async (id, body, revision) => { await comments.write({ id, body, revision }); }}
    onDelete={async (id, revision) => { await comments.write({ id, revision, deleted: true }); }} />;
}
