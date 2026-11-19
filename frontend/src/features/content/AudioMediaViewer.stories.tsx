import { View, StyleSheet } from "react-native";
import { AudioMedia } from "./MediaPlayers";
import { useState } from "react";
import { NowPlayingAudioSession, nowPlayingAsset as asset } from "../../../.storybook/NowPlayingAudioSession";
import audioAnalysis from "../../../.storybook/nowPlayingAudioAnalysis.json";
import { useAudioPlayback } from "../../hooks/useAudioPlayback";
import { MobilePreview } from "../../../.storybook/MobilePreview";
import { EntryMediaViewer } from "./EntryMediaViewer";
import type { AudioTimelineMessage } from "./AudioTimelineDiscussion";
import { Button } from "../../components/Button";

export default { title: "Expo/Audio/Media viewer comments", parameters: { layout: "fullscreen" } };
const audio = { id: String(asset.id), title: asset.title!, url: asset.playback_url!, duration: audioAnalysis.duration };
// Illustrative comments, already attached to this audio when the viewer opens.
const existing: AudioTimelineMessage[] = [
  { id: "a", assetId: audio.id, seconds: 1.8, author: "Sam", body: "Keep this quiet opening. It makes the entrance feel bigger." },
  { id: "b", assetId: audio.id, seconds: 10.4, author: "Maya", body: "This is where the groove starts to open up." },
  { id: "near", assetId: audio.id, seconds: 10.6, author: "Jon", body: "Let this hit ring out a little longer." },
  { id: "c", assetId: audio.id, seconds: 11.2, author: "Alex", body: "Could the bass come forward a little here?" },
  { id: "d", assetId: audio.id, seconds: 19.6, author: "Sam", body: "Try carrying this energy into the next section." },
].map(message => ({ ...message, canEdit: message.author === "Sam", revision: 1 }));
function ViewerContent({ treatment = "pins", privateNotes = false, empty = false, readOnly = false, fail = false }: {
  treatment?: "pins" | "rail"; privateNotes?: boolean; empty?: boolean; readOnly?: boolean; fail?: boolean;
}) {
  const [messages, setMessages] = useState(empty ? [] : privateNotes ? existing.filter(message => message.author === "Sam") : existing);
  const [open, setOpen] = useState(true);
  const playback = useAudioPlayback();
  return <>
      <Button onPress={() => setOpen(true)}>Open audio viewer</Button>
      {open && <EntryMediaViewer onClose={() => { playback.pause(); setOpen(false); }} entry={{ id: 61, format: "mixed_media", format_data: null,
        content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id, nodeId: "audio-study" } }] },
      }} audioDiscussion={{ messages, room: privateNotes ? undefined : { id: 101, name: "Small hours studio" }, duration: audio.duration, treatment,
        audience: privateNotes ? "Private comment" : "Small hours studio",
        onEdit: readOnly ? undefined : async (id, body) => {
          if (fail) throw new Error("Storybook save failure");
          setMessages(previous => previous.map(message => message.id === id ? { ...message, body, revision: (message.revision ?? 0) + 1 } : message));
        },
        onDelete: readOnly ? undefined : async id => {
          if (fail) throw new Error("Storybook delete failure");
          setMessages(previous => previous.filter(message => message.id !== id));
        },
        onAdd: readOnly ? undefined : async message => {
          if (fail) throw new Error("Storybook save failure");
          setMessages(previous => [...previous, { ...message, id: `new-${previous.length}`, author: "Sam", canEdit: true, revision: 1 }]);
        },
      }} />}
  </>;
}
function Viewer(props: Parameters<typeof ViewerContent>[0]) { return <NowPlayingAudioSession><ViewerContent {...props} /></NowPlayingAudioSession>; }
export const WaveformPins = () => <Viewer />;
export const CommentRail = () => <Viewer treatment="rail" />;
export const ProjectComments = () => <Viewer privateNotes />;
export const Empty = () => <Viewer empty />;
export const ReadOnly = () => <Viewer readOnly />;
export const SaveError = () => <Viewer fail />;
export const MobileWaveformPins = () => <MobilePreview group="expo-audio-media-viewer-comments" story="waveform-pins" />;
export const MobileCommentRail = () => <MobilePreview group="expo-audio-media-viewer-comments" story="comment-rail" />;

function ConnectedViewerContent() {
  const [open, setOpen] = useState(true);
  return <><Button onPress={() => setOpen(true)}>Open audio viewer</Button>{open && <EntryMediaViewer onClose={() => setOpen(false)} entry={{ id: 61, format: "mixed_media", format_data: null,
    content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id, nodeId: "audio-study" } }] },
  }} />}</>;
}
/** Production entry viewer and controller, with only the network boundary mocked. */
export const ConnectedEntryViewer = () => <NowPlayingAudioSession><ConnectedViewerContent /></NowPlayingAudioSession>;

function AudioTileContent() {
  const [open, setOpen] = useState(false);
  return <View style={tileStyles.page}>
    <View style={tileStyles.tile}><AudioMedia asset={asset} source={{ uri: asset.playback_url! }} tiled onOpen={() => setOpen(true)} /></View>
    {open && <EntryMediaViewer onClose={() => setOpen(false)} entry={{ id: 61, format: "mixed_media", format_data: null,
      content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id, nodeId: "audio-study" } }] },
    }} />}
  </View>;
}
const tileStyles = StyleSheet.create({ page: { padding: 24 }, tile: { width: "100%", maxWidth: 480, height: 220 } });
/** Real tile hit targets and the shared viewer; no alternate player implementation. */
export const TileOpensViewer = () => <NowPlayingAudioSession><AudioTileContent /></NowPlayingAudioSession>;
