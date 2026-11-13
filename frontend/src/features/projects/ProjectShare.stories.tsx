import { NowPlayingAudioSession } from "../../../.storybook/NowPlayingAudioSession";
import { MobilePreview } from "../../../.storybook/MobilePreview";
import { ViewportShell } from "../../components/ViewportShell";
import { PageScrollView } from "../../components/PageScrollView";
import { RoomIcon } from "../../components/RoomIcon";
import { ObjectIdentity } from "../../components/ObjectIdentity";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ProjectShareSelection } from "./ProjectShare";
import { buildEntryShareManifest } from "../../lib/entryShareSelection";
export default { title: "Expo/Projects/Share selection" };
const document = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const manifest = buildEntryShareManifest({
  revision: "story-v1", format: "mixed_media", format_data: { title: "Leaving the sky unfinished" },
  content: { type: "doc", content: [...document("The body stays together as one selection, even when the entry contains several paragraphs.").content,
    { type: "image", attrs: { src: "/wall-study.jpg", width: 843, height: 1116, alt: "River study" } },
    { type: "image", attrs: { src: "/wall-study.jpg", width: 843, height: 1116, alt: "Second study" } }] },
  feedback: [
    { id: 1, originalRoomId: 7, authorized: true, authorName: "Maya", content: document("The open sky gives the trees room to breathe.") },
    { id: 3, originalRoomId: 7, authorized: false, authorName: "A former participant", content: document("Retained privately, but no longer available to share.") },
    { id: 2, originalRoomId: 8, authorized: true, authorName: "Jon", content: document("Feedback from another Room stays out of this share.") },
  ],
}, 7);
function Fixture({ busy = false, initial = "all", narrow = false }: { busy?: boolean; initial?: "all" | "media" | "none"; narrow?: boolean }) {
  const [selected, setSelected] = useState(manifest.units.filter(unit => unit.eligible && (initial === "all" || initial === "media" && unit.kind === "media")).map(unit => unit.id));
  return <ScrollView style={[styles.frame, narrow && styles.narrow]}><View style={styles.content}>
    <ProjectShareSelection manifest={manifest} selected={selected} disabled={busy}
      toggle={id => setSelected(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id])} />
  </View></ScrollView>;
}
export const InitiallySelected = () => <Fixture />;
export const Sharing = () => <Fixture busy />;
export const TitleBodyAndFeedbackExcluded = () => <Fixture initial="media" />;
export const NothingSelected = () => <Fixture initial="none" />;
export const NarrowSelection = () => <Fixture narrow />;
const styles = StyleSheet.create({ frame: { height: 820, maxWidth: 560, alignSelf: "center", width: "100%" }, narrow: { maxWidth: 390 }, content: { padding: 16 } });

const audioManifest = buildEntryShareManifest({
  revision: "audio-comments-v1", format: "mixed_media", format_data: { title: "Evening sketch" },
  content: { type: "doc", content: [
    ...document("A quieter opening, with a little more space between the phrases.").content,
    { type: "audio", attrs: { audioAssetId: 99003, nodeId: "evening-audio" } },
  ] },
}, 7);
const audioUnit = audioManifest.units.find(unit => unit.kind === "media")!;
const audioComments = [
  { id: "quiet", audioUnitId: audioUnit.id, seconds: 1.8, author: "You", body: "Keep this quiet opening. It makes the entrance feel bigger." },
  { id: "groove", audioUnitId: audioUnit.id, seconds: 10.4, author: "You", body: "Let the groove open up here." },
  { id: "private", audioUnitId: audioUnit.id, seconds: 19.6, author: "You", body: "Try the alternate ending before sending the next version." },
];
function AudioCommentsTreatment({ oneExcluded = false, busy = false }: { oneExcluded?: boolean; busy?: boolean }) {
  const [selected, setSelected] = useState(audioManifest.units.map(unit => unit.id));
  const [commentIds, setCommentIds] = useState(audioComments.filter(comment => !oneExcluded || comment.id !== "private").map(comment => comment.id));
  return <NowPlayingAudioSession><ViewportShell suppressAudioPlayer>
    <View style={[layout.content, layout.appBar]}><Text style={layout.appBarTitle}>Share with a Room</Text></View>
    <PageScrollView><View style={[layout.content, audioStyles.form]}>
      <View style={audioStyles.roomChip}><ObjectIdentity icon={size => <RoomIcon name="Small hours studio" size={size} />}>Small hours studio</ObjectIdentity></View>
      <ProjectShareSelection manifest={audioManifest} selected={selected} disabled={busy}
        toggle={id => setSelected(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id])}
        audioComments={{ items: audioComments, selectedIds: commentIds,
          toggle: id => setCommentIds(value => value.includes(id) ? value.filter(item => item !== id) : [...value, id]),
        }} />
    </View></PageScrollView>
  </ViewportShell></NowPlayingAudioSession>;
}
export const AudioComments = () => <AudioCommentsTreatment />;
export const OneCommentExcluded = () => <AudioCommentsTreatment oneExcluded />;
export const SharingWithAudioComments = () => <AudioCommentsTreatment busy />;
export const MobileAudioComments = () => <MobilePreview group="expo-projects-share-selection" story="audio-comments" />;
const audioStyles = StyleSheet.create({ form: { paddingTop: 12, paddingBottom: 24, gap: 16 }, roomChip: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20, backgroundColor: tokens.surface } });
