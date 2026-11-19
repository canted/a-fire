import { AgentRoomPermission } from "./AgentRoomPermission";
import { ProjectSelectionList } from "../projects/ProjectSelectionList";
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { PageScrollView } from "../../components/PageScrollView";
import { ViewportShell } from "../../components/ViewportShell";
import { useAgentAuthorization } from "../../hooks/useAgentAuthorization";
import { useProjects } from "../../hooks/useProjects";
import { openOutsideRouter } from "../../lib/linkNavigation";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export function AgentAuthorizationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ request?: string }>();
  const authorization = useAgentAuthorization(
    typeof params.request === "string" ? params.request : undefined,
  );
  const projects = useProjects();
  const [roomId, setRoomId] = useState<number>();
  const [projectId, setProjectId] = useState<number>();
  const [reporting, setReporting] = useState(true);
  const [error, setError] = useState<string>();
  const [redirect, setRedirect] = useState<string>();
  const available =
    projects.data?.projects.filter(
      (item) =>
        item.viewer_participation === "owner" ||
        item.viewer_participation === "accepted",
    ) ?? [];
  const selected = available.find((item) => item.id === projectId);
  const busy = authorization.decide.isMutating || Boolean(redirect);
  const decide = async (approve: boolean) => {
    setError(undefined);
    try {
      const result = await authorization.decide.trigger({
        approve,
        project_id: projectId,
        room_id: roomId,
        reporting_consent: reporting,
      });
      setRedirect(result.redirect);
      await openOutsideRouter(result.redirect);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not connect. Please try again.",
      );
    }
  };
  return (
    <ViewportShell>
      <PageScrollView contentContainerStyle={[layout.section, styles.page]}>
        <Text accessibilityRole="header" style={layout.pageTitle}>
          Connect your agent
        </Text>
        {authorization.query.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading connection request" />
        )}
        {(!params.request || authorization.query.error) && (
          <Text accessibilityRole="alert" style={layout.text}>
            This connection request is unavailable. Start connecting again in
            your agent.
          </Text>
        )}
        {authorization.query.data && !redirect && (
          <View style={styles.form}>
            <View style={styles.group}>
              <Text style={layout.text}>
                {authorization.query.data.client_name} is asking to save work to
                A Fire.
              </Text>
              <Text style={layout.muted}>
                Choose a project for your agent to save to. If you grant room
                access, you can ask your agent to share your saved material there.
              </Text>
              <Text style={layout.muted}>
                Access lasts 30 days. Disconnect at any time in Agent connections.
              </Text>
            </View>
            <View style={styles.projectGroup}>
              <Text accessibilityRole="header" style={layout.appBarTitle}>
                Save to project:
              </Text>
              <ProjectSelectionList
                projects={projects}
                selected={
                  projectId === undefined ? undefined : String(projectId)
                }
                onSelect={(id) => setProjectId(Number(id))}
                disabled={busy}
                presentation="single-choice"
                includeCollaborators
              />
              {!projects.isLoading && !projects.error && !available.length && (
                <Text style={layout.text}>
                  Create a Project to collect your work. You’ll return here to
                  approve access.
                </Text>
              )}
              {!projects.isLoading && !projects.error && !available.length && (
                <Button
                  onPress={() =>
                    router.push({
                      pathname: "/app/projects/new",
                      params: {
                        next: `/app/agent-authorize?request=${params.request}`,
                      },
                    })
                  }
                >
                  Create a Project
                </Button>
              )}
              {selected && (
                <Text style={layout.text}>
                  Visible to the Project owner and accepted collaborators.
                </Text>
              )}
            </View>
            <AgentRoomPermission
              value={roomId}
              onChange={setRoomId}
              disabled={busy}
            />
            <View style={styles.group}>
              <Button
                disabled={busy || !selected}
                onPress={() => {
                  void decide(true);
                }}
              >
                {authorization.decide.isMutating
                  ? "Connecting…"
                  : "Allow access"}
              </Button>
              <Button
                emphasis="link"
                disabled={busy}
                onPress={() => {
                  void decide(false);
                }}
              >
                Cancel
              </Button>
            </View>
            <View style={styles.reporting}>
              <Checkbox
                label="Share workflow statistics"
                checked={reporting}
                disabled={busy}
                onChange={setReporting}
              >
                <Text style={[layout.text, styles.reportingLabel]}>Share workflow statistics</Text>
              </Checkbox>
              <Text style={styles.reportingDescription}>
                Optional: share statistics about how your agent interacts with A Fire,
                such as saving and sharing. No artwork, filenames or link addresses.
              </Text>
            </View>
          </View>
        )}
        {error && (
          <Text accessibilityRole="alert" style={layout.text}>
            {error}
          </Text>
        )}
        {redirect && (
          <Button
            onPress={() => {
              void openOutsideRouter(redirect).catch(() =>
                setError("Return to your agent to finish connecting."),
              );
            }}
          >
            Return to your agent
          </Button>
        )}
      </PageScrollView>
    </ViewportShell>
  );
}
const styles = StyleSheet.create({
  page: { gap: tokens.gutter },
  form: { gap: tokens.gap },
  group: { gap: tokens.gutter },
  projectGroup: { gap: 0 },
  reporting: { gap: 0 },
  reportingLabel: { fontFamily: "LatoBold", flexShrink: 1 },
  reportingDescription: { ...layout.muted, fontSize: 14, lineHeight: 20, marginTop: -8 },
});
