import { useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { ProjectTimelineEntry } from "./ProjectScreen";
import { SavedReplyAudioPreview, type SavedReplyAudioTreatment } from "./SavedReplyAudioPreview";
import type { ProjectEntry } from "../../lib/api/projectEntries";
import { audioPreviewAsset } from "../../../.storybook/mediaFixture";
import { tokens } from "../../styles/tokens";

export default { title: "Expo/Projects/Saved reply audio experiment", component: SavedReplyAudioPreview };
const text = "Keep the pause before the final line. It gives the ending space without explaining it.";
const treatments = [
  { id: "chip", title: "1. Inline audio chip", description: "Play, time, and a fixed 48px waveform form a one-line chip. The words flow alongside it and onto the next line." },
  { id: "tiles", title: "2. Text and audio tiles", description: "The existing two-tile layout splits text and audio left/right. Audio-only replies use the full width." },
  { id: "single", title: "3. One item only", description: "Show text when present; otherwise show audio. Mixed replies get no extra audio control or badge in this preview." },
] as const;
const entry: ProjectEntry = {
  id: 902, kind: "feedback", author: { id: 1, username: "Will" }, source_author_name: "Maya", source_entry_id: 901,
  created_at: "2026-11-10T12:00:00Z", updated_at: "2026-11-10T12:00:00Z", format: "mixed_media", can_edit: false, can_share: false, submissions: [],
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
};
function Example({ treatment, kind, longName = false, open, playing, toggle }: { treatment: SavedReplyAudioTreatment; kind: "text" | "audio" | "mixed"; longName?: boolean; open: (message: string) => void; playing: boolean; toggle: () => void }) {
  const author = longName ? "Alexandria Rivera from the printmaking workshop" : "Maya";
  const previewEntry: ProjectEntry = { ...entry, id: 902 + treatments.findIndex(item => item.id === treatment) * 10 + ["text", "audio", "mixed"].indexOf(kind) + (longName ? 3 : 0), source_author_name: author,
    content: { type: "doc", content: [...(kind === "audio" ? [] : entry.content.content ?? []), ...(kind === "text" ? [] : [{ type: "audio", attrs: { audioAssetId: audioPreviewAsset.id } }])] } };
  const onOpen = () => open(`Open the saved reply from ${author} in this Project.`);
  return <View style={styles.example}>
    <Text style={styles.label}>{kind === "text" ? "Text only · current height" : kind === "audio" ? "Audio only" : longName ? "Audio + text · long name" : "Audio + text"}</Text>
    <ProjectTimelineEntry entry={previewEntry} detail={false} projectId="42" open={onOpen} edit={() => {}} share={() => {}} openLink={onOpen}
      replyPreview={<SavedReplyAudioPreview treatment={treatment} author={author} text={kind === "audio" ? "" : text} onOpen={onOpen}
        audio={kind === "text" ? undefined : { duration: 52, position: playing ? 18 : 0, playing, spectrum: audioPreviewAsset.spectrum,
          onToggle: () => { toggle(); open(`${playing ? "Pause" : "Play"} preview · ${author}.`); } }} />} />
  </View>;
}
function ComparisonPage({ only, narrow = false }: { only?: SavedReplyAudioTreatment; narrow?: boolean }) {
  const { width } = useWindowDimensions();
  const [playing, setPlaying] = useState<string>();
  const [action, setAction] = useState("Choose Play or open a card to check the separate actions.");
  const columns = only ? 1 : width >= 1080 ? 3 : width >= 720 ? 2 : 1;
  const panelWidth = Math.min(370, (width - 32 - (columns - 1) * 24) / columns);
  const example = (treatment: SavedReplyAudioTreatment, kind: "text" | "audio" | "mixed", longName = false) => {
    const key = `${treatment}-${kind}-${longName}`;
    return <Example treatment={treatment} kind={kind} longName={longName} open={setAction} playing={playing === key} toggle={() => setPlaying(current => current === key ? undefined : key)} />;
  };
  return <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
    <Text accessibilityRole="header" style={styles.title}>Sound in a saved reply</Text>
    <Text style={styles.intro}>The inline chip is the selected Project treatment: reply typography, a 16px play circle with 4px breathing room, and a two-line body. Earlier alternatives remain here for comparison.</Text>
    <View style={styles.panels}>
      {treatments.filter(treatment => !only || treatment.id === only).map(treatment => <View key={treatment.id} style={[styles.panel, { width: narrow ? Math.min(296, panelWidth) : panelWidth }]}>
        <Text accessibilityRole="header" style={styles.heading}>{treatment.title}</Text>
        <Text style={styles.description}>{treatment.description}</Text>
        {example(treatment.id, "text")}
        {example(treatment.id, "audio")}
        {example(treatment.id, "mixed")}
        {example(treatment.id, "mixed", true)}
      </View>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.status}>{action}</Text>
    <Text style={styles.note}>This comparison simulates Play/Pause. Live Project reply chips use the existing authorized media reads and session audio player.</Text>
  </ScrollView>;
}
export const Comparison = () => <ComparisonPage />;
export const InlineAudioChip = () => <ComparisonPage only="chip" />;
export const TextAndAudioTiles = () => <ComparisonPage only="tiles" />;
export const OneItemOnly = () => <ComparisonPage only="single" />;
export const NarrowComparison = () => <ComparisonPage narrow />;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.surface },
  pageContent: { padding: 16, paddingBottom: 32, gap: 16, alignItems: "flex-start" },
  title: { fontFamily: "LatoBold", fontSize: 24, lineHeight: 30, color: tokens.ink },
  intro: { fontFamily: "Lato", fontSize: 16, lineHeight: 24, color: tokens.ink, maxWidth: 720 },
  panels: { flexDirection: "row", flexWrap: "wrap", gap: 24, alignItems: "flex-start" },
  panel: { gap: 16, minWidth: 0 },
  heading: { fontFamily: "LatoBold", fontSize: 18, lineHeight: 24, color: tokens.ink },
  description: { fontFamily: "Lato", fontSize: 14, lineHeight: 20, color: tokens.inkMuted, minHeight: 60 },
  example: { gap: 6 },
  label: { fontFamily: "Lato", fontSize: 12, lineHeight: 16, color: tokens.inkMuted },
  status: { fontFamily: "LatoBold", fontSize: 14, lineHeight: 20, color: tokens.ink },
  note: { fontFamily: "Lato", fontSize: 12, lineHeight: 18, color: tokens.inkMuted, maxWidth: 720 },
});
