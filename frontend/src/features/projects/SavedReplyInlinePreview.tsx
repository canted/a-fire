import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { MediaPlayControl } from "../../components/MediaPreviewControls";
import { UserIdentityName } from "../../components/UserIdentity";
import { AudioWaveform } from "../content/AudioWaveform";
import { AuthorStripe, SavedReplyPreview } from "../rooms/MessageGroup";
import { formatAudioTime } from "../../lib/audioPresentation";
import type { AudioSpectrum } from "../../../../types/audio-spectrum";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export type SavedReplyInlineAudio = {
  duration: number; playing: boolean; position: number; spectrum?: AudioSpectrum; onToggle: () => void;
  disabled?: boolean; status?: "Loading" | "Processing" | "Retry";
};
export type SavedReplyInlinePreviewProps = { author: string; avatarUrl?: string | null; text: string; onOpen: () => void; audio?: SavedReplyInlineAudio };

/** Project previews retain the reply body's typography and two-line height. Playback is a sibling of navigation. */
export function SavedReplyInlinePreview({ author, avatarUrl, text, audio, onOpen }: SavedReplyInlinePreviewProps) {
  if (!audio) return <SavedReplyPreview author={author} avatarUrl={avatarUrl} text={text} onPress={onOpen} stripeSize="savedReply" size="standard" />;
  return <View style={styles.preview} testID="saved-reply-inline-preview">
    <Button emphasis="bare" accessibilityLabel={`Open saved reply from ${author}`} onPress={onOpen} style={styles.open}><View /></Button>
    <View pointerEvents="none" style={styles.stripe}><AuthorStripe name={author} avatarUrl={avatarUrl} size="savedReply" /></View>
    <View pointerEvents="box-none" style={styles.flow}>
      <View pointerEvents="none" style={styles.author}><UserIdentityName username={author} compact size="standard" /></View>
      <Button emphasis="bare" disabled={audio.disabled} accessibilityLabel={`${audio.status === "Retry" ? "Retry" : audio.playing ? "Pause" : "Play"} audio reply from ${author}`}
        onPress={audio.onToggle} hitSlop={10} style={styles.chip}>
        <View testID="saved-reply-audio-chip" pointerEvents="none" style={styles.chipContent}>
          <View testID="saved-reply-chip-play"><MediaPlayControl presentationOnly size="inline" playing={audio.playing} background={tokens.mediaTileControl} /></View>
          <Text style={styles.time}>{audio.status || formatAudioTime(audio.playing ? audio.position : audio.duration)}</Text>
          <View style={styles.waveform}><AudioWaveform height={16} spectrum={audio.spectrum} progress={audio.playing && audio.duration ? audio.position / audio.duration : undefined} /></View>
        </View>
      </Button>
      {text.split(/\s+/).filter(Boolean).map((word, index) => <View pointerEvents="none" key={index}><Text style={layout.text}>{word}{" "}</Text></View>)}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  preview: { height: 48, width: "100%", flexDirection: "row", gap: 6, alignItems: "stretch" },
  open: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 0, minHeight: 0, paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0 },
  stripe: { width: 19, flexDirection: "row", alignItems: "stretch", flexShrink: 0 },
  flow: { flex: 1, minWidth: 0, height: 48, overflow: "hidden", flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start", alignItems: "center" },
  author: { maxWidth: "100%", height: 24, justifyContent: "center", marginRight: 6 },
  chip: { zIndex: 2, height: 24, minHeight: 24, paddingHorizontal: 4, paddingVertical: 0, borderRadius: 12, marginRight: 4, backgroundColor: tokens.surfaceMuted },
  chipContent: { height: 24, flexDirection: "row", alignItems: "center", gap: 4 },
  time: { fontFamily: "Lato", fontSize: 12, lineHeight: 20, color: tokens.inkMuted, flexShrink: 0 },
  waveform: { width: 48, height: 16, flexShrink: 0 },
});
