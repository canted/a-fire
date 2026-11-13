import { SavedReplyInlinePreview } from "./SavedReplyInlinePreview";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { MediaPlayControl } from "../../components/MediaPreviewControls";
import { UserIdentityName } from "../../components/UserIdentity";
import { AudioWaveform } from "../content/AudioWaveform";
import { AuthorStripe, SavedReplyPreview } from "../rooms/MessageGroup";
import { formatAudioTime } from "../../lib/audioPresentation";
import { mediaMosaic } from "../../lib/mediaMosaic";
import type { AudioSpectrum } from "../../../../types/audio-spectrum";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export type SavedReplyAudioTreatment = "chip" | "tiles" | "single";
export type SavedReplyAudioPreviewProps = {
  treatment: SavedReplyAudioTreatment;
  author: string;
  text: string;
  onOpen: () => void;
  /** Playback remains owned by the session player; this component only presents supplied state/actions. */
  audio?: { duration: number; playing: boolean; position: number; spectrum?: AudioSpectrum; onToggle: () => void };
};

/** Candidate Project presentation, currently mounted only by the comparison experiment. */
export function SavedReplyAudioPreview({ treatment, author, text, audio, onOpen }: SavedReplyAudioPreviewProps) {
  const [width, setWidth] = useState(0);
  if (treatment === "chip") return <SavedReplyInlinePreview author={author} text={text} audio={audio} onOpen={onOpen} />;
  if (!audio || (treatment === "single" && text)) return <SavedReplyPreview author={author} text={text} onPress={onOpen} stripeSize="savedReply" size="standard" />;
  const label = `${audio.playing ? "Pause" : "Play"} audio reply from ${author}`;
  const play = <MediaPlayControl presentationOnly size="small" playing={audio.playing} background={tokens.mediaTileControl} />;
  const duration = <Text style={styles.time}>{formatAudioTime(audio.playing ? audio.position : audio.duration)}</Text>;
  const waveform = () => <View style={styles.waveform}><AudioWaveform height={20} spectrum={audio.spectrum}
    progress={audio.playing && audio.duration ? audio.position / audio.duration : undefined} /></View>;
  const name = <UserIdentityName username={author} compact inline size="small" />;
  const audioTile = <Button emphasis="bare" accessibilityLabel={label} onPress={audio.onToggle} style={styles.audioTile}>
    <View pointerEvents="none" style={styles.audioTileContent}>
      <View style={styles.line}>{play}{duration}</View>
      {waveform()}
    </View>
  </Button>;
  if (treatment === "tiles" && text) {
    const unit = Math.max(0, (width - 12) / 4);
    return <View style={styles.tiledPreview} testID="saved-reply-audio-tiles" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Button emphasis="bare" accessibilityLabel={`Open saved reply from ${author}`} onPress={onOpen} style={styles.open}><View /></Button>
      <View pointerEvents="box-none" style={styles.mosaic}>
        {width > 0 && mediaMosaic(2).map((tile, index) => <View key={index} pointerEvents={index ? "box-none" : "none"} style={[styles.mosaicTile, { left: tile.x * (unit + 4), width: tile.width * (unit + 4) - 4 }]}>
          {index ? audioTile : <View style={styles.textTile}>
            <View style={styles.stripe}><AuthorStripe name={author} size="savedReply" /></View>
            <Text numberOfLines={2} style={[layout.text, styles.tileCopy]}>{name}{"\u2002"}{text}</Text>
          </View>}
        </View>)}
      </View>
    </View>;
  }
  return <View style={styles.preview} testID={`saved-reply-audio-${treatment}`}>
    <Button emphasis="bare" accessibilityLabel={`Open saved reply from ${author}`} onPress={onOpen} style={styles.open}><View /></Button>
    <View pointerEvents="none" style={styles.stripe}><AuthorStripe name={author} size="savedReply" /></View>
    <View pointerEvents="box-none" style={styles.content}>
      <View pointerEvents="box-none" style={styles.line}>
        <View pointerEvents="none" style={styles.authorName}><UserIdentityName username={author} compact size="small" /></View>
        <Button emphasis="bare" accessibilityLabel={label} onPress={audio.onToggle} hitSlop={10} style={styles.audioOnlyControl}>
          <View pointerEvents="none" style={styles.line}>{play}{duration}</View>
        </Button>
      </View>
      <View pointerEvents="none" style={styles.line}>{waveform()}</View>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  preview: { height: 48, width: "100%", flexDirection: "row", gap: 6, alignItems: "stretch" },
  open: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, zIndex: 0, minHeight: 0, paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0 },
  stripe: { width: 19, flexDirection: "row", alignItems: "stretch", flexShrink: 0 },
  content: { flex: 1, minWidth: 0, height: 48 },
  line: { height: 24, flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 },
  authorName: { flex: 1, minWidth: 0 },
  waveform: { flex: 1, minWidth: 0, height: 20 },
  time: { fontFamily: "Lato", fontSize: 12, lineHeight: 20, color: tokens.inkMuted, flexShrink: 0 },
  audioOnlyControl: { zIndex: 2, minHeight: 24, height: 24, paddingHorizontal: 0, paddingVertical: 0 },
  tiledPreview: { height: 48, width: "100%" },
  mosaic: { height: 48, borderRadius: 16, overflow: "hidden" },
  textTile: { height: 48, flexDirection: "row", gap: 8 },
  tileCopy: { flex: 1, minWidth: 0 },
  mosaicTile: { position: "absolute", top: 0, bottom: 0, minWidth: 0, borderRadius: 4, overflow: "hidden" },
  audioTile: { zIndex: 2, height: 48, minHeight: 48, paddingHorizontal: 4, paddingVertical: 0, borderRadius: 4, backgroundColor: tokens.surfaceMuted, alignItems: "stretch" },
  audioTileContent: { height: 48, gap: 2 },
});
