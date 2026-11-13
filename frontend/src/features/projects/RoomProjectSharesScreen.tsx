import { ObjectIdentity } from "../../components/ObjectIdentity";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { PageScrollView } from "../../components/PageScrollView";
import { ViewportShell } from "../../components/ViewportShell";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { useRoomProjectShares } from "../../hooks/useRoomProjectShares";
import { ProjectTimelineEntry } from "./ProjectScreen";
import type { ProjectEntry } from "../../lib/api/projectEntries";
import { Icon } from "../../components/Icon";
import { projectTimelineRows } from "../../lib/projectTimeline";
import { ProjectIcon } from "./ProjectIcon";
import { layout } from "../../styles/layout";

export function RoomProjectSharesScreen() {
  const { entryId } = useLocalSearchParams<{ entryId: string }>();
  const query = useRoomProjectShares(entryId);
  const navigation = useRoomNavigation();
  const page = query.data?.[0];
  const entries = query.items.flatMap(item => {
    const created = item.created_at ?? item.published_at ?? "";
    const material: ProjectEntry = { id: item.id, kind: "material", author: { id: item.user.id, username: item.user.username },
      created_at: created, updated_at: created, content: item.content, format: item.format, format_data: item.format_data,
      can_edit: false, can_share: false, submissions: [] };
    const replies = [...(item.shared_feedback ?? []).filter(reply => !(item.saved_responses ?? []).some(saved => Number(saved.id) === reply.source_reply_id)),
      ...(item.saved_responses ?? []).map(reply => ({ source_author_id: null, author_name: reply.author,
        source_shared_entry_id: item.id, source_reply_id: Number(reply.id), source_room_id: item.room_id ?? 0,
        content: reply.content ?? { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: reply.text }] }] },
        format: "mixed_media" as const, format_data: null,
      }))];
    return [...replies.slice().reverse().map((reply, index): ProjectEntry => ({
      id: -(item.id * 1000 + index + 1), kind: "feedback", author: { id: reply.source_author_id ?? 0, username: reply.author_name },
      source_author_name: reply.author_name, source_entry_id: item.id, source_shared_entry_id: reply.source_shared_entry_id ?? item.id,
      source_reply_id: reply.source_reply_id, source_room_id: reply.source_room_id, source_available: true,
      created_at: created, updated_at: created, content: reply.content, format: reply.format, format_data: reply.format_data,
      can_edit: false, can_share: false, submissions: [],
    })), material];
  });
  return (
    <ViewportShell>
      <View style={[layout.content, layout.appBar]}>
        <Button style={layout.appBarBack} emphasis="bare" size="icon" hitSlop={4} accessibilityLabel="Back to shared work"
          onPress={() => navigation.returnTo(`/app/entries/${entryId}`)}><Icon name="caretLeft" size={24} /></Button>
        <ObjectIdentity accessibilityRole="header" size="navigation" numberOfLines={1} style={layout.grow}
          icon={page ? iconSize => <ProjectIcon name={page.project.name} size={iconSize} /> : undefined}>{page?.project.name || "Project"}</ObjectIdentity>
      </View>
      <PageScrollView contentContainerStyle={[layout.section, styles.content]}>
        {query.isLoading && <ActivityIndicator accessibilityLabel="Loading shared work" />}
        {query.error ? <View style={styles.content}>
          <Text style={layout.text}>Couldn’t load shared work.</Text>
          <Button onPress={() => void query.mutate()}>Try again</Button>
        </View> : projectTimelineRows(entries).map(({ entry, connected }) => {
          const item = query.items.find(item => item.id === (entry.kind === "feedback" ? entry.source_entry_id : entry.id))!;
          const open = () => navigation.destination(`/app/entries/${item.id}${entry.kind === "feedback" && entry.source_reply_id ? `?reply=${entry.source_reply_id}` : ""}`);
          return <ProjectTimelineEntry key={entry.id} entry={entry} connected={connected}
            statement={entry.kind === "material" ? item.room_statement : undefined}
            contentPresentation={entry.kind === "material" ? { id: item.id, content: item.content, format: item.format, format_data: item.format_data ?? null } : undefined}
            detail={false} projectId={String(item.project_id ?? "")}
            open={open} onMediaOpen={open}
            edit={() => {}} share={() => {}} openLink={navigation.destination}
          />;
        })}
        {page && !query.error && !query.items.length && <Text style={layout.text}>Nothing shared.</Text>}
        {query.hasMore && <Button disabled={query.isValidating} onPress={() => void query.loadMore()}>Show more</Button>}
      </PageScrollView>
    </ViewportShell>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 4 },
});
