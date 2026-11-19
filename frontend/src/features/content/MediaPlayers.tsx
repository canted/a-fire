import type { AudioTimelineAnnotations } from "./AudioTimelineViewport.types";
import { DocumentEntryContext } from "./DocumentContext";
import { formatPreciseAudioTimestamp } from "../../lib/audioTimestamp";
import { audioStyles } from "./AudioMedia.styles";
import { useRecordingPreview } from "../../hooks/useRecordingPreview";
import { AUDIO_SPECTRUM_VERSION } from "../../../../types/audio-spectrum";
import { useAudioSeekControl } from "../../hooks/useAudioSeekControl";
import { useEffect, useRef, useState, useContext, type ReactNode } from "react";
import { PixelRatio, Platform, StyleSheet, Text, View } from "react-native";
import { useEvent } from "expo";
import { useAudioPlayback } from "../../hooks/useAudioPlayback";
import { useVideoPlayer, VideoView } from "expo-video";
import type { MediaAsset } from "../../hooks/useMediaSource";
import { useMediaPlayback } from "../../hooks/useMediaPlayback";
import { useAudioSpectrum } from "../../hooks/useAudioSpectrum";
import { MediaPlayControl } from "../../components/MediaPreviewControls";
import { AudioTimelineViewport } from "./AudioTimelineViewport";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { AudioWaveform } from "./AudioWaveform";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
const time = (seconds: number) =>
  `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, "0")}`;
type Source = { uri: string; headers?: Record<string, string> };
export function AudioMedia({
  audioSurface,
  asset,
  seconds,
  audioNodeId,
  tiled = false,
  expanded = false,
  previewOnly = false,
  onReply,
  onOpen,
  audioTimeline,
  audioTimelineAction,
  audioTimelinePositions,
  audioTimelineStarts,
}: {
  audioSurface?: "raised";
  onOpen?: () => void;
  audioTimeline?: AudioTimelineAnnotations;
  audioTimelineAction?: ReactNode;
  audioTimelinePositions?: number[];
  audioTimelineStarts?: number[];
  previewOnly?: boolean;
  expanded?: boolean;
  audioNodeId?: string;
  onReply?: (seconds: number) => void;
  source: Source;
  asset: MediaAsset;
  seconds?: number;
  tiled?: boolean;
}) {
  const [fullWaveform, setFullWaveform] = useState(false);
  const [timelineWidth, setTimelineWidth] = useState(0);
  const compact = !expanded;
  const tileLayout = tiled || compact;
  const entryId = useContext(DocumentEntryContext);
  const reducedMotion = useReducedMotion();
  const spectrum = useAudioSpectrum(asset.id, asset.spectrum);
  const completeSpectrum = spectrum.data?.version === AUDIO_SPECTRUM_VERSION && spectrum.data.status === "ready" && Boolean(spectrum.data.peaks?.length);
  const recordingPreview = useRecordingPreview(asset.id, completeSpectrum);
  const playback = useAudioPlayback();
  const [pausedSeek, setPausedSeek] = useState<{ assetId: number; seconds: number }>();
  const current = playback.targetId === String(asset.id);
  const playing = current && playback.playing;
  const pendingSeconds = pausedSeek?.assetId === asset.id ? pausedSeek.seconds : undefined;
  const position = current ? playback.position : pendingSeconds ?? 0;
  const duration = current && Number.isFinite(playback.duration) && playback.duration > 0
    ? playback.duration
    : (asset.duration_ms ?? 0) / 1000;
  const error = current && playback.error;
  const seek = (seconds: number) => {
    const next = Math.max(0, Math.min(duration, seconds));
    if (current) playback.seek(next);
    else setPausedSeek({ assetId: asset.id, seconds: next });
  };
  const seekControl = useAudioSeekControl({
    position,
    duration,
    seek,
    title: asset.title || "audio",
  });
  const toggle = () =>
    playing
      ? playback.pause()
      : playback.play(String(asset.id), { startAt: current ? position : pendingSeconds ?? seconds, audioNodeId, ...(entryId ? { entryId } : {}) });
  const compactWaveform = <AudioWaveform
    height={tileLayout ? "100%" : 60}
    spectrum={spectrum.data}
    recordingPreview={Boolean(recordingPreview)}
    peaks={recordingPreview?.peaks}
    progress={!previewOnly && current && (expanded || playing || position > 0) ? (duration ? position / duration : 0) : undefined}
  />;
  const transport = (<View pointerEvents="box-none" style={[tileLayout && audioStyles.audioControls, compact && !tiled && audioStyles.inlineControls]}>
            <MediaPlayControl
              size={tileLayout ? "small" : "regular"}
              background={tileLayout ? tokens.mediaTileControl : "rgba(0, 0, 0, 0.5)"}
              foreground="#ffffff"
              playing={!previewOnly && playing}
              {...(previewOnly ? { presentationOnly: true as const } : {
                label: playing ? "Pause audio" : seconds !== undefined ? `Play from ${time(seconds)}` : "Play audio",
                onPress: () => { void toggle(); },
              })}
            />
            <View pointerEvents={onOpen && !previewOnly ? "none" : "auto"} style={styles.transportDetails}>
            <Text style={[layout.muted, tileLayout && audioStyles.controlTime]}>
              {time(!previewOnly && current ? position : duration)}
            </Text>
            {compact && !tiled && !previewOnly && <Text numberOfLines={1} style={audioStyles.filename}>{asset.title || "Audio"}</Text>}
            </View>
          </View>);
  return (
    <View style={tiled && { height: "100%" }}><View style={[audioStyles.audio, expanded && styles.expandedAudio, tileLayout && audioStyles.tileAudio, compact && !tiled && audioStyles.inlineAudio, audioSurface === "raised" && audioStyles.raisedAudio]}>
      {error && !previewOnly ? (
        <>
          <Text accessibilityRole="alert" style={layout.text}>
            Audio unavailable.
          </Text>
          <Button
            emphasis="link"
            style={styles.retry}
            onPress={() => {
              void playback.play(String(asset.id), {
                startAt: seconds,
                audioNodeId, ...(entryId ? { entryId } : {}),
              });
            }}
          >
            Retry audio
          </Button>
        </>
      ) : (
        <>
          {!previewOnly && expanded && !tiled && <Text style={[layout.text, expanded && styles.audioTitle]}>{asset.title || "Audio"}</Text>}
          {expanded && !previewOnly ? (
            <View style={styles.timeline} onLayout={event => setTimelineWidth(event.nativeEvent.layout.width)}>
              <AudioTimelineViewport full={fullWaveform} position={position} duration={duration} onSeek={seek} disabled={playing} onInteract={() => {}}
                reducedMotion={reducedMotion} control={seekControl}>
                {(worldWidth, viewportWidth) => <View style={{ width: worldWidth }}>
                  <AudioWaveform height={220} spectrum={spectrum.data} recordingPreview={Boolean(recordingPreview)} peaks={recordingPreview?.peaks} annotationPositions={audioTimelinePositions} annotationEdge="top" annotationStarts={audioTimelineStarts} contourColor={tokens.ink} edgeToEdge />
                  {typeof audioTimeline === "function" ? audioTimeline(viewportWidth, worldWidth) : audioTimeline}
                  <View style={styles.timeAxis}>
                    {Array.from({ length: fullWaveform ? 6 : Math.ceil(Math.min(10, duration)) + 3 }, (_, index) => fullWaveform ? index * duration / 5 : Math.floor(Math.max(0, position - 5)) + index)
                      .filter(second => second <= duration).map((second, index) => <View key={index} style={[styles.tick, { left: `${second / Math.max(0.001, duration) * 100}%` }, fullWaveform && index === 0 && styles.firstTick, fullWaveform && index === 5 && styles.lastTick]}>
                        <View style={styles.tickLine} /><Text style={styles.tickLabel}>{time(second)}</Text>
                      </View>)}
                  </View>
                </View>}
              </AudioTimelineViewport>
              <View testID="audio-timeline-cursor" pointerEvents="none" style={[styles.centerCursor, fullWaveform && { left: 0, transform: [{ translateX: PixelRatio.roundToNearestPixel(Math.max(0, Math.min(1, position / Math.max(0.001, duration))) * timelineWidth) }] }]}><View style={styles.cursorDot} /><View style={[styles.cursorDot, styles.cursorEnd]} /></View>
            </View>
          ) : onOpen && !previewOnly ? (
            <Button emphasis="bare" accessibilityLabel="Open audio in media viewer"
              style={[StyleSheet.absoluteFill, styles.waveformOpen]} onPress={onOpen}>
              <View pointerEvents="none" style={audioStyles.waveform}>{compactWaveform}</View>
            </Button>
          ) : (
            <View style={tileLayout && audioStyles.waveform}>
              {compactWaveform}
            </View>
          )}
          {expanded && !previewOnly && <>
            <View style={styles.timeRow}>
              <View style={styles.timeAction}>{audioTimelineAction}</View>
              <Text accessibilityLiveRegion="none" style={styles.presentTime}>{formatPreciseAudioTimestamp(position)}</Text>
              <Button emphasis="bare" size="icon" shape="circle" style={styles.zoomControl}
                accessibilityLabel={fullWaveform ? "Zoom in to ten seconds" : "Zoom out to full waveform"}
                disabled={duration <= 10} onPress={() => setFullWaveform(value => !value)}>
                <Icon name={fullWaveform ? "magnifyingGlassPlus" : "magnifyingGlassMinus"} size={24} />
              </Button>
            </View>
            <View style={styles.transport}>
              <Button emphasis="bare" accessibilityLabel="Skip back 10 seconds" style={styles.skipControl} shape="circle" onPress={() => seek(position - 10)}><Icon name="arrowArcLeft" size={24} /></Button>
              <MediaPlayControl size="large" background={tokens.ink} foreground={tokens.onPrimary} playing={playing} label={playing ? "Pause audio" : "Play audio"} onPress={() => { void toggle(); }} />
              <Button emphasis="bare" accessibilityLabel="Skip ahead 10 seconds" style={styles.skipControl} shape="circle" onPress={() => seek(position + 10)}><Icon name="arrowArcRight" size={24} /></Button>
            </View>
          </>}
          {!expanded && transport}
        </>
      )}
    </View>
          {onReply && !previewOnly && !error && (
            <Button
              emphasis="link"
              onPress={() => {
                playback.pause();
                onReply(position);
              }}
            >
              Reply at {time(position)}
            </Button>
          )}
    </View>
  );
}
export function VideoMedia({
  source,
  asset,
  tiled = false,
  autoPlay = false,
  previewOnly = false,
}: {
  previewOnly?: boolean;
  source: Source;
  asset: MediaAsset;
  tiled?: boolean;
  autoPlay?: boolean;
}) {
  const video = useRef<VideoView>(null);
  const started = useRef(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const player = useVideoPlayer(null, (player) => {
    player.timeUpdateEventInterval = 0.25;
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  useEffect(() => {
    void player.replaceAsync({ ...source, useCaching: false }).catch(() => {});
  }, [player, source]);
  const progress = useEvent(player, "timeUpdate");
  const activate = useMediaPlayback(
    `video:${asset.id}`,
    {
      pause: () => player.pause(),
      position: progress?.currentTime ?? 0,
      seek: (seconds) => {
        player.currentTime = seconds;
      },
    },
    status === "readyToPlay",
  );
  useEffect(() => {
    if (autoPlay && status === "readyToPlay" && !started.current) {
      started.current = true;
      activate();
      player.play();
    }
  }, [autoPlay, status, player, activate]);
  useEffect(() => {
    const listener = player.addListener("playingChange", (event) => {
      if (event.isPlaying) activate();
    });
    return () => listener.remove();
  }, [player, activate]);
  // Web replacement loads through the mounted VideoView, including after errors.
  return (
    <View style={tiled && { height: "100%" }}>
      <VideoView
        ref={video}
        player={player}
        nativeControls={!previewOnly && status !== "error"}
        crossOrigin="use-credentials"
        fullscreenOptions={{ enable: true }}
        style={[
          styles.video,
          tiled
            ? { height: "100%" }
            : {
                aspectRatio:
                  asset.width && asset.height
                    ? asset.width / asset.height
                    : 16 / 9,
              },
          status === "error" && styles.failedVideo,
        ]}
        accessibilityLabel={asset.title || "Video"}
      />
      {status === "error" ? (
        <View style={styles.mediaError}>
          <Text style={layout.text}>Video unavailable.</Text>
          {!previewOnly && (
            <Button
              emphasis="link"
              style={styles.retry}
              onPress={() => {
                void player
                  .replaceAsync({ ...source, useCaching: false })
                  .catch(() => {});
              }}
            >
              Retry video
            </Button>
          )}
        </View>
      ) : (
        <>
          {!previewOnly && Platform.OS === "ios" && tiled && (
            <Button
              accessibilityLabel="Full screen video"
              emphasis="ghost"
              style={styles.fullscreen}
              onPress={() => {
                setFullscreenError(false);
                void video.current
                  ?.enterFullscreen()
                  .catch(() => setFullscreenError(true));
              }}
            >
              <Icon name="frameCorners" size={20} />
            </Button>
          )}
          {fullscreenError && (
            <Text accessibilityRole="alert" style={layout.text}>
              Could not open full screen. Try again.
            </Text>
          )}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  timeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingVertical: 8 },
  timeAction: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  expandedAudio: { backgroundColor: tokens.raisedSurface },
  audioTitle: { textAlign: "center", marginBottom: 20 },
  timeline: { position: "relative" },
  centerCursor: { zIndex: 1, position: "absolute", top: 0, left: "50%", height: 220, width: 2, backgroundColor: tokens.ink },
  cursorDot: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: tokens.ink, left: -2, top: -3 },
  cursorEnd: { top: undefined, bottom: -3 },
  timeAxis: { height: 28, position: "relative" },
  tick: { position: "absolute", top: 0, alignItems: "center", width: 40, marginLeft: -20 },
  firstTick: { marginLeft: 0, alignItems: "flex-start" },
  lastTick: { marginLeft: -40, alignItems: "flex-end" },
  tickLine: { height: 6, width: 1, backgroundColor: tokens.borderStrong },
  tickLabel: { fontFamily: "Lato", fontSize: 11, lineHeight: 20, color: tokens.muted },
  presentTime: { flex: 1, fontFamily: "LatoBold", fontSize: 36, lineHeight: 46, textAlign: "center", color: tokens.ink, marginTop: 0, fontVariant: ["tabular-nums"] },
  zoomControl: { width: 48, minWidth: 48, height: 48, backgroundColor: "transparent" },
  skipControl: { width: 48, minWidth: 48, height: 48, backgroundColor: tokens.surface },
  transport: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24, paddingVertical: 12 },
  transportDetails: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 },
  waveformOpen: { paddingHorizontal: 0, paddingVertical: 0, borderRadius: 0 },
  retry: { minHeight: 48 },
  failedVideo: { opacity: 0 },
  mediaError: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: tokens.raisedSurface,
  },
  video: { width: "100%" },
  fullscreen: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 44,
    backgroundColor: tokens.raisedSurface,
  },
});
