import { lazy, Suspense, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useIsFocused } from "expo-router/react-navigation";
import { useAudioPlayback } from "../../hooks/useAudioPlayback";
import { useAudioSpectrum } from "../../hooks/useAudioSpectrum";
import { layout } from "../../styles/layout";
import { Button } from "../../components/Button";
import { BandMeter } from "./BandMeter";
import { sampleNowPlayingSpectrum } from "../../lib/audioIndicator";
import { useReducedMotion } from "../../hooks/useReducedMotion";
const AudioAssetMediaViewer = lazy(() => import("./EntryMediaViewer").then(module => ({ default: module.AudioAssetMediaViewer })));

/** Session indicator only; playback controls live in the shared media viewer. */
export function AudioPlayerWidget() {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const playback = useAudioPlayback();
  const spectrum = useAudioSpectrum(
    playback.track ? Number(playback.track.id) : undefined,
  );
  const [viewerOpen, setViewerOpen] = useState(false);
  if (!focused || !playback.targetId) return null;
  const { track, position, duration } = playback;
  const frame = sampleNowPlayingSpectrum(spectrum.data, reduced ? duration / 2 : position, duration);
  return (
    <View style={layout.toolbarIconSlot} testID="audio-session-indicator">
      <Button emphasis="bare" size="icon" style={layout.toolbarIconTarget} accessibilityLabel={`${playback.playing ? "Now playing" : "Audio paused"}: ${track?.title || "audio"}. Open media viewer`}
        onPress={() => setViewerOpen(true)}>
        <View style={[layout.toolbarIconCircle, !playback.playing && styles.paused]}><BandMeter frame={frame} /></View>
      </Button>
      {viewerOpen && <Suspense fallback={null}>
        <AudioAssetMediaViewer entryId={track?.entryId ?? (track?.sourceType === "Post" ? Number(track.sourceId) || undefined : track?.sourceType === "Reply" ? Number(track.parentPostId) || undefined : undefined)} assetId={playback.targetId} audioNodeId={track?.audioNodeId}
          onClose={() => setViewerOpen(false)} />
      </Suspense>}
    </View>
  );
}
const styles = StyleSheet.create({
  paused: { opacity: 0.45 },
});
