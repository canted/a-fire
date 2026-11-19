import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SWRConfig, unstable_serialize } from "swr";
import { StoryAudioPlaybackProvider } from "../../.storybook/playbackFixture";
import { audioPreviewAsset } from "../../.storybook/mediaFixture";
import { AUDIO_SPECTRUM_VERSION } from "../../../types/audio-spectrum";
import { ViewportShell } from "./ViewportShell";
import { ViewportToolbar } from "./ViewportToolbar";
import { BottomToolbar } from "./BottomToolbar";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { PageScrollView } from "./PageScrollView";
import { ReplyComposer } from "../features/entries/ReplyComposer";
import type { useEntryComposition } from "../hooks/useEntryReplies";
import { ChatComposer } from "../features/rooms/ChatComposer";
import { WorkspaceFixture } from "../features/rooms/RoomWorkspace.stories";
import { useMentionTargets } from "../hooks/useMentionTargets";
import type { useChatComposition } from "../hooks/useChatComposition";
import type { useRoomDraft } from "../hooks/useRooms";
import { emptyRoomDraft, type RoomDraft } from "../lib/chatComposition";
import { layout } from "../styles/layout";
import { tokens } from "../styles/tokens";
import { NowPlayingAudioSession } from "../../.storybook/NowPlayingAudioSession";
import { useAudioPlayback } from "../hooks/useAudioPlayback";
import { MobilePreview } from "../../.storybook/MobilePreview";

export default { title: "Expo/Interface/Bottom toolbar", component: BottomToolbar,
  parameters: { layout: "fullscreen" }, excludeStories: ["AudioSession"] };

const spectrum = audioPreviewAsset.spectrum;
/** Typed session fixture; production widget, waveform and layout are unchanged. */
export function AudioSession({ children, initial = "playing" }: { children: ReactNode; initial?: "playing" | "idle" | "loading" | "error" }) {
  const [cache] = useState(() => new Map());
  const [active, setActive] = useState(initial !== "idle");
  const [playing, setPlaying] = useState(initial === "playing");
  const [position, setPosition] = useState(83);
  const track = { id: String(audioPreviewAsset.id), title: "Evening sketch", playbackUrl: "", downloadUrl: "", sourceType: "Post" as const, sourceId: "61" };
  return <SWRConfig value={{ provider: () => cache, fallback: {
    [unstable_serialize(["audio-spectrum", AUDIO_SPECTRUM_VERSION, audioPreviewAsset.id])]: spectrum,
  }, isPaused: () => true, revalidateOnMount: false, revalidateOnFocus: false }}>
    <StoryAudioPlaybackProvider value={{ targetId: active ? track.id : undefined, track: active ? track : null,
      playing, loading: initial === "loading", error: initial === "error" ? "Audio unavailable. Try again." : undefined,
      position, duration: 169, play: async () => { setActive(true); setPlaying(true); },
      pause: () => setPlaying(false), toggle: () => setPlaying(value => !value),
      close: () => setActive(false), seek: value => setPosition(Math.max(0, Math.min(169, value))),
    }}>{children}</StoryAudioPlaybackProvider>
  </SWRConfig>;
}
function AddAction({ onPress }: { onPress: () => void }) {
  return <Button style={layout.entryFab} shape="pill" color={tokens.projectEntryAction}
    accessibilityLabel="Add entry" onPress={onPress}><Icon name="plusBold" color={tokens.paper} size={24} /></Button>;
}
function ActionPage({ two = false, initial = "playing" }: { two?: boolean; initial?: "playing" | "idle" | "loading" | "error" }) {
  const [notice, setNotice] = useState<string | null>(null);
  return <AudioSession initial={initial}><ViewportShell>
    <View style={[layout.content, layout.appBar]}><Text style={layout.appBarTitle}>{two ? "Small hours studio" : "Evening sketches"}</Text></View>
    <PageScrollView><View style={styles.content}>
      <Text style={layout.pageTitle}>{two ? "Shared in the Room" : "Project entries"}</Text>
      <Text style={layout.text}>A quieter version, with a little more room between the phrases.</Text>
      <Text style={layout.muted}>Evening sketch · 2:49</Text>
      <Button emphasis="outline" onPress={() => setNotice("Saved to Evening sketches")}>Show toast</Button>
      {Array.from({ length: 8 }, (_, i) => <Text key={i} style={layout.text}>Sketch {i + 1} — listening notes and work in progress.</Text>)}
    </View></PageScrollView>
    <ViewportToolbar presentation="actions"
      leadingAction={two ? <Button shape="pill" emphasis="outline" style={{ backgroundColor: tokens.surface }} accessibilityLabel="Open Chat" onPress={() => setNotice("Chat opened in this preview")}>Chat</Button> : undefined}
      trailingAction={<AddAction onPress={() => setNotice("Add entry selected in this preview")} />}
      toast={{ message: notice, onDismiss: () => setNotice(null) }} />
  </ViewportShell></AudioSession>;
}
function ChatPage({ toast = false, editing = false, entry = false, live = false }: { toast?: boolean; editing?: boolean; entry?: boolean; live?: boolean }) {
  const [notice, setNotice] = useState<string | null>(toast ? "Saved to Evening sketches" : null);
  const [away, setAway] = useState(true);
  const [, setFocused] = useState(editing);
  const [value, setValue] = useState<RoomDraft>(emptyRoomDraft);
  const current = useRef(value); current.current = value;
  const mentions = useMentionTargets(undefined, false);
  const draft: ReturnType<typeof useRoomDraft> = { ...value, read: () => current.current,
    update: patch => setValue(previous => ({ ...previous, ...(typeof patch === "function" ? patch(previous) : patch) })) };
  const composition: ReturnType<typeof useChatComposition> = { mentions, error: null, setError: () => {}, busy: false, stage: "idle",
    send: async () => { setValue(emptyRoomDraft()); setFocused(false); setNotice("Message sent"); } };
  const entryComposition: ReturnType<typeof useEntryComposition> = { ...composition, lastSentId: undefined, replaceAttachment: async () => {} };
  const toolbar = <div onFocusCapture={() => setFocused(true)} onBlurCapture={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }}><View style={[styles.composer, entry && styles.replyComposer]}>{entry ? <ReplyComposer title="this entry" draft={draft} composition={entryComposition} autoFocus={editing} /> : <ChatComposer title="the Room" draft={draft} composition={composition} autoFocus={editing} />}</View></div>;
  const Session = live ? NowPlayingAudioSession : AudioSession;
  if (entry) return <Session><ViewportShell toolbarSurface={tokens.raisedSurface}>
    <PageScrollView><View style={styles.content}><Text style={layout.pageTitle}>Entry replies</Text><Text style={layout.text}>A place to discuss this work.</Text></View></PageScrollView>
    <ViewportToolbar presentation="compact">{toolbar}</ViewportToolbar>
  </ViewportShell></Session>;
  return <Session><WorkspaceFixture toolbar={toolbar}
    toolbarOptions={{ presentation: "compact",
      toast: { message: notice, onDismiss: () => setNotice(null) },
      scrollToPresent: away ? <Button shape="circle" size="icon" emphasis="outline" accessibilityLabel="Scroll to present" onPress={() => setAway(false)}><Icon name="arrowDown" size={22} /></Button> : undefined,
    }} content={<PageScrollView><View style={styles.content}>
      {live && <LivePlaybackControl />}
      <Text style={layout.pageTitle}>Earlier in the conversation</Text>
      <Text style={layout.text}>Maya: The space after the second phrase is working beautifully.</Text>
      <Text style={layout.text}>Alex: I’ll try a version with a longer ending tonight.</Text>
      <Button emphasis="outline" onPress={() => { setNotice("Saved to Evening sketches"); setAway(true); }}>Show toast and scroll to present</Button>
      <Text style={layout.muted}>The compact band meter opens the media viewer while you compose.</Text>
    </View></PageScrollView>} /></Session>;
}
function LivePlaybackControl() {
  const playback = useAudioPlayback();
  return <Button emphasis="outline" onPress={playback.toggle}>{playback.playing ? "Pause excerpt" : "Play excerpt"}</Button>;
}
export const LiveBandMeter = () => <ChatPage live />;
export const MobileLiveBandMeter = () => <MobilePreview story="live-band-meter" />;
export const OneFloatingAction = () => <ActionPage />;
export const TwoFloatingActions = () => <ActionPage two />;
export const WithoutAudio = () => <ActionPage two initial="idle" />;
export const LoadingAudio = () => <ActionPage two initial="loading" />;
export const AudioError = () => <ActionPage two initial="error" />;
export const ChatDrawer = () => <ChatPage />;
export const ChatToastAndScrollToPresent = () => <ChatPage toast />;
export const EntryComposer = () => <ChatPage entry editing />;
export const MobileEntryComposer = () => <MobilePreview story="entry-composer" />;
export const ChatComposing = () => <ChatPage editing />;
const styles = StyleSheet.create({
  content: { paddingTop: 24, gap: 24 },
  composer: { paddingTop: 8, backgroundColor: tokens.surface },
  replyComposer: { backgroundColor: tokens.raisedSurface },
});


export const MobileOneAction = () => <MobilePreview story="one-floating-action" />;
export const MobileTwoActions = () => <MobilePreview story="two-floating-actions" />;
export const NarrowMobileTwoActions = () => <MobilePreview story="two-floating-actions" width={320} />;
export const MobileChatWithOverlays = () => <MobilePreview story="chat-toast-and-scroll-to-present" />;
export const MobileChatComposing = () => <MobilePreview story="chat-composing" />;
