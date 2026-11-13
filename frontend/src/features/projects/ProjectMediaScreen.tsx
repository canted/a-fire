import { useLocalSearchParams } from "expo-router";
import { useProjectEntryRead } from "../../hooks/useProjects";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { EntryMediaViewer } from "../content/EntryMediaViewer";

export function ProjectMediaScreen() {
  const { projectId, entryId, mediaIndex } = useLocalSearchParams<{ projectId: string; entryId: string; mediaIndex: string }>();
  const query = useProjectEntryRead(projectId, entryId);
  const navigation = useRoomNavigation();
  return <EntryMediaViewer entry={query.error ? undefined : query.data} mediaIndex={Number(mediaIndex) || 0}
    loading={query.isLoading} retry={() => { void query.mutate().catch(() => {}); }}
    onClose={() => navigation.returnTo(`/app/projects/${projectId}/entries/${entryId}`)} />;
}
