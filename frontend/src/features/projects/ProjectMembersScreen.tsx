import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { PageScrollView } from "../../components/PageScrollView";
import { ViewportShell } from "../../components/ViewportShell";
import { useProject, useProjectMembers } from "../../hooks/useProjects";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { layout } from "../../styles/layout";
import { ProjectMembers } from "./ProjectMembers";

export function ProjectMembersScreen() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const query = useProject(projectId);
  const membership = useProjectMembers(projectId);
  const navigation = useRoomNavigation();
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<string>();
  const run = async (action: { username: string } | { userId: number }, message: string) => {
    setError(undefined);
    setStatus(undefined);
    try {
      await membership.trigger(action);
      setStatus(message);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update members. Try again.");
      return false;
    }
  };
  const project = query.data;
  return <ViewportShell>
    <View style={[layout.content, layout.appBar]}>
      <Button size="icon" emphasis="bare" style={layout.appBarBack} accessibilityLabel="Back to project"
        onPress={() => navigation.ancestor(`/app/projects/${projectId}`)}><Icon name="caretLeft" size={24} /></Button>
      <Text accessibilityRole="header" style={layout.appBarTitle}>Project members</Text>
    </View>
    <PageScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={layout.section}>
      {query.isLoading && <ActivityIndicator accessibilityLabel="Loading project members" />}
      {query.error ? <View style={layout.section}>
        <Text accessibilityRole="alert" style={layout.text}>Couldn’t load members. Your access may have changed.</Text>
        <Button onPress={() => { void query.mutate().catch(() => {}); }}>Try again</Button>
      </View> : project && (project.invitation_only || project.viewer_participation === "pending"
        ? <Text style={layout.text}>Accept your invitation on the Project page to see its members.</Text>
        : <ProjectMembers project={project} busy={membership.isMutating} error={error} status={status}
          invite={username => run({ username }, `Invitation sent to ${username}.`)}
          remove={(person, pending) => run({ userId: person.id }, pending
            ? `Invitation for ${person.username} cancelled.` : `${person.username} removed from the Project.`)} />)}
    </PageScrollView>
  </ViewportShell>;
}
