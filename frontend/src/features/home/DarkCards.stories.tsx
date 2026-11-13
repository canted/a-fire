import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { HomeProjectTiles } from "./HomeProjectTiles.web";
import { ProjectList } from "../projects/ProjectsScreen";
import { RoomList } from "../rooms/AllRoomsScreen";
import { ProjectTimelineEntry } from "../projects/ProjectScreen";
import { useEntryCardTreatment, type EntryCardTreatment } from "./homeProjectStyles";
import type {
  ProjectEntry,
  ProjectSummary,
} from "../../lib/api/projectEntries";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export default {
  title: "Expo/Appearance/Dark cards",
  globals: { theme: "dark" },
};
const person = { id: 1, username: "Alex" };
const projects: ProjectSummary[] = [
  "Light studies",
  "Songs for the evening",
  "A longer project title that needs to wrap",
].map((name, index) => ({
  id: index + 1,
  name,
  owner: person,
  participants: [],
  pending_participants: [],
  rooms: [],
  updated_at: "2026-11-09",
  viewer_participation: "owner",
  icon_color: index ? "purple" : "yellow",
}));
const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const original: ProjectEntry = {
  id: 1,
  kind: "material",
  author: person,
  created_at: "2026-11-09T12:00:00Z",
  updated_at: "2026-11-09T12:00:00Z",
  content: {
    type: "doc",
    content: [
      {
        type: "image",
        attrs: {
          src: "/wall-study.jpg",
          width: 843,
          height: 1116,
          alt: "River and open sky",
        },
      },
    ],
  },
  format: "mixed_media",
  can_edit: true,
  can_share: true,
  submissions: [],
};
const reply: ProjectEntry = {
  ...original,
  id: 2,
  kind: "feedback",
  can_edit: false,
  can_share: false,
  source_author_name: "Maya",
  source_available: false,
  content: doc(
    "The quiet space before the final line makes the ending feel open. Keep that pause.",
  ),
};
const entries = [
  original,
  reply,
  {
    ...original,
    id: 3,
    content: doc("Morning notes"),
    intent: "Morning notes",
  },
  { ...reply, id: 4, source_author_name: "Jon", content: original.content },
].map((entry) => ({ project: projects[0], entry }));
const rooms = [
  { id: 1, name: "Small hours studio" },
  { id: 2, name: "A Music Workshop" },
  { id: 3, name: "Field recordings and experimental scores" },
];
function Study({ treatment }: { treatment?: EntryCardTreatment }) {
  const [opened, setOpened] = useState("");
  const selected = useEntryCardTreatment(treatment);
  return (
    <View style={styles.study}>
      <Text accessibilityRole="header" style={styles.title}>
        {selected === "charcoal" ? "Charcoal" : "Ringer"}
      </Text>
      <Text style={layout.muted}>
        {selected !== "charcoal"
          ? "Bright edges and dividers. Dark content inside."
          : "Lighter charcoal surfaces against the page background."}
      </Text>
      <Text accessibilityRole="header" style={styles.heading}>
        Entry tiles
      </Text>
      <HomeProjectTiles
        entries={entries}
        cardTreatment={treatment}
        onOpenEntry={({ entry }) => setOpened(`Entry ${entry.id}`)}
      />
      <Text accessibilityRole="header" style={styles.heading}>
        Rooms
      </Text>
      <View style={styles.rooms}>
        <RoomList
          rooms={rooms}
          treatment={treatment}
          onOpen={(id) => setOpened(`Room ${id}`)}
        />
      </View>
      <Text accessibilityRole="header" style={styles.heading}>
        Projects
      </Text>
      <ProjectList
        projects={projects}
        treatment={treatment}
        onOpen={(id) => setOpened(`Project ${id}`)}
      />
      <Text accessibilityRole="header" style={styles.heading}>
        Saved reply
      </Text>
      <ProjectTimelineEntry
        entry={reply}
        cardTreatment={treatment}
        detail={false}
        projectId="1"
        open={() => setOpened("Saved reply")}
        edit={() => {}}
        share={() => {}}
        openLink={setOpened}
      />
      <Text accessibilityLiveRegion="polite" style={layout.muted}>
        {opened
          ? `Opened: ${opened}`
          : "Select any tile, row or reply to check its action."}
      </Text>
    </View>
  );
}
export const Applied = () => (
  <View style={styles.page}><Study /></View>
);
export const Ringer = () => (
  <View style={styles.page}>
    <Study treatment="ringer" />
  </View>
);
export const Charcoal = () => (
  <View style={styles.page}>
    <Study treatment="charcoal" />
  </View>
);
export const Comparison = () => (
  <View style={[styles.page, styles.comparison]}>
    <Study treatment="ringer" />
    <Study treatment="charcoal" />
  </View>
);
const styles = StyleSheet.create({
  page: {
    backgroundColor: tokens.surface,
    padding: 16,
    alignItems: "center",
    minHeight: "100%",
  },
  comparison: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "flex-start",
    gap: 40,
  },
  study: { width: "100%", maxWidth: 390, gap: 8 },
  title: { color: tokens.ink, fontFamily: "PoppinsSemibold", fontSize: 26 },
  heading: {
    color: tokens.ink,
    fontFamily: "LatoBold",
    fontSize: 18,
    marginTop: 16,
  },
  rooms: { height: 184 },
});
