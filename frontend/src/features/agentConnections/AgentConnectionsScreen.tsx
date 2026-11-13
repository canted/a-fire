import { ObjectIdentity } from "../../components/ObjectIdentity";
import { RoomIcon } from "../../components/RoomIcon";
import { useRooms } from "../../hooks/useRooms";
import { AgentRoomPermission } from "./AgentRoomPermission";
import { ProjectSelectionList } from "../projects/ProjectSelectionList";
import { ProjectIcon } from "../projects/ProjectIcon";
import type { AgentConnection } from "../../lib/api/agentConnections";
import type { ProjectSummary } from "../../lib/api/projects";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { PageScrollView } from "../../components/PageScrollView";
import { ViewportShell } from "../../components/ViewportShell";
import { Checkbox } from "../../components/Checkbox";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { tokens } from "../../styles/tokens";
import { Input } from "../../components/Input";
import { useAgentConnections } from "../../hooks/useAgentConnections";
import { useProject, useProjects } from "../../hooks/useProjects";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { apiBaseUrl } from "../../lib/api";
import { layout } from "../../styles/layout";

export function AgentConnectionsScreen() {
  const agents = useAgentConnections();
  const rooms = useRooms();
  const [roomId, setRoomId] = useState<number>();
  const projects = useProjects();
  const navigation = useRoomNavigation();
  const [projectId, setProjectId] = useState<number>();
  const [name, setName] = useState("My Codex");
  const [reporting, setReporting] = useState(true);
  const [key, setKey] = useState<{ id: string; token: string }>();
  const [error, setError] = useState<string>();
  const busy = agents.create.isMutating || agents.revoke.isMutating;
  const project = projects.data?.projects.find((item) => item.id === projectId);
  const available =
    projects.data?.projects.filter(
      (item) =>
        item.viewer_participation === "owner" ||
        item.viewer_participation === "accepted",
    ) ?? [];
  return (
    <ViewportShell>
      <View style={[layout.content, layout.appBar, styles.appBar]}>
        <Button
          style={layout.appBarBack}
          hitSlop={4}
          size="icon"
          emphasis="bare"
          accessibilityLabel="Back"
          onPress={() => navigation.returnTo()}
        >
          <Icon name="caretLeft" size={24} />
        </Button>
        <Text
          accessibilityRole="header"
         numberOfLines={1}
          style={[layout.appBarTitle, styles.heading]}
        >
          Agent Connections
        </Text>
      </View>
      <PageScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text style={layout.text}>
          Choose a project for your agent to save to. If you grant room access,
          you can ask your agent to share your saved material there.
        </Text>
        <Text style={layout.muted}>
          Access lasts 30 days. Disconnect at any time in Agent connections.
        </Text>
        <Text style={layout.text}>
          For the simplest setup, add {apiBaseUrl.replace(/\/api\/?$/, "")}
          /api/mcp in your agent and choose sign in. A Fire will ask you to
          choose a Project and approve access.
        </Text>
        <Text accessibilityRole="header" style={styles.heading}>
          Manual connection key
        </Text>
        <View style={styles.group}>
          <Text style={layout.text}>Connection name</Text>
          <Input
            accessibilityLabel="Connection name"
            style={styles.input}
            value={name}
            onChangeText={setName}
            maxLength={80}
          />
        </View>
        <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.heading}>
            Save to project:
          </Text>
          <ProjectSelectionList
            projects={projects}
            selected={projectId === undefined ? undefined : String(projectId)}
            onSelect={(id) => setProjectId(Number(id))}
            disabled={busy}
            presentation="single-choice"
            includeCollaborators
          />
          {!projects.isLoading && !projects.error && !available.length && (
            <Text style={layout.muted}>
              Join or create a Project before connecting an agent.
            </Text>
          )}
          {project && (
            <Text style={layout.muted}>
              Visible to the Project owner and accepted collaborators.
            </Text>
          )}
        </View>
        <AgentRoomPermission
          value={roomId}
          onChange={setRoomId}
          disabled={busy || Boolean(key)}
        />
        <View style={styles.reporting}>
          <Checkbox
            label="Share workflow statistics"
            checked={reporting}
            onChange={setReporting}
          />
          <Text style={styles.reportingDescription}>
            Optional: share statistics about how your agent interacts with A Fire,
            such as saving and sharing. No artwork, filenames or link addresses.
          </Text>
        </View>
        <Button
          disabled={busy || !project || !name.trim() || Boolean(key)}
          onPress={() => {
            setError(undefined);
            void agents.create
              .trigger({
                project_id: projectId!,
                room_id: roomId,
                name: name.trim(),
                reporting_consent: reporting,
              })
              .then(setKey)
              .catch((reason) =>
                setError(
                  reason instanceof Error
                    ? reason.message
                    : "Could not create connection",
                ),
              );
          }}
        >
          {agents.create.isMutating ? "Creating…" : "Create connection key"}
        </Button>
        {key && (
          <View style={styles.key}>
            <Text style={layout.text}>
              Shown once. Store this key privately in your agent’s connection
              settings. It expires in 30 days.
            </Text>
            <Text selectable style={[layout.text, styles.token]}>
              {key.token}
            </Text>
            <Text style={layout.muted}>
              Connect to {apiBaseUrl.replace(/\/api\/?$/, "")}/api/mcp using
              bearer-token authentication. Agents that support OAuth can connect
              to this address and ask you to sign in instead of using a key.
            </Text>
            <Button
              emphasis="outline"
              onPress={() => {
                setKey(undefined);
                agents.create.reset();
              }}
            >
              I have stored the key
            </Button>
          </View>
        )}
        {error && (
          <Text accessibilityRole="alert" style={layout.text}>
            {error}
          </Text>
        )}
        <View style={styles.connections}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={styles.heading}
          >
            Your connections
          </Text>
          {agents.query.isLoading && (
            <ActivityIndicator accessibilityLabel="Loading connections" />
          )}
          {agents.query.error && (
            <Button
              onPress={() => {
                void agents.query.mutate().catch(() => {});
              }}
            >
              Retry loading connections
            </Button>
          )}
          {!agents.query.isLoading &&
            !agents.query.error &&
            agents.query.data?.length === 0 && (
              <Text style={layout.muted}>No connections yet.</Text>
            )}
          {agents.query.data?.map((connection) => {
            const room = rooms.data?.rooms.find(
              (item) => Number(item.id) === connection.room_id,
            );
            const destination = projects.data?.projects.find(
              (item) => item.id === connection.project_id,
            );
            return (
              <View key={connection.id} style={styles.connection}>
                <Text
                  accessibilityRole="header"
                  aria-level={3}
                  style={styles.connectionTitle}
                >
                  {connection.name}
                </Text>
                <View style={styles.destinations}>
                  <ConnectionProject
                    connection={connection}
                    project={destination}
                  />
                  {connection.room_id ? (
                    <View style={styles.destination}>
                      <Text
                        style={[styles.connectionMeta, styles.destinationLabel]}
                      >
                        Room:
                      </Text>
                      {room ? (
                        <ObjectIdentity style={layout.grow} numberOfLines={1}
                          icon={iconSize => <RoomIcon
                              name={room.name || "Room"}
                              avatarUrl={room.avatar_url}
                              size={iconSize}
                            />}>
                            {room.name || "Room"}
                        </ObjectIdentity>
                      ) : (
                        <Text style={styles.connectionMeta}>
                          {rooms.isLoading
                            ? "Loading Room…"
                            : "Room unavailable"}
                        </Text>
                      )}
                    </View>
                  ) : (
                    <Text style={styles.connectionMeta}>
                      Project capture only
                    </Text>
                  )}
                </View>
                <View style={styles.connectionFooter}>
                  <Text
                    style={[styles.connectionMeta, styles.connectionStatus]}
                  >
                    {connection.revoked_at
                      ? "Disconnected"
                      : new Date(connection.expires_at) <= new Date()
                        ? "Expired"
                        : `Expires ${new Date(connection.expires_at).toLocaleDateString()}`}
                  </Text>
                  {!connection.revoked_at && (
                    <Button
                      emphasis="outline"
                      style={styles.disconnect}
                      accessibilityLabel={`Disconnect ${connection.name}`}
                      disabled={busy}
                      onPress={() => {
                        setError(undefined);
                        void agents.revoke
                          .trigger(connection.id)
                          .then(() => {
                            if (key?.id === connection.id) {
                              setKey(undefined);
                              agents.create.reset();
                            }
                          })
                          .catch(() =>
                            setError("Could not disconnect. Try again."),
                          );
                      }}
                    >
                      Disconnect
                    </Button>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </PageScrollView>
    </ViewportShell>
  );
}

/** Resolve an authorized destination even when it is outside the loaded picker pages. */
function ConnectionProject({
  connection,
  project,
}: {
  connection: AgentConnection;
  project?: ProjectSummary;
}) {
  const detail = useProject(project ? undefined : connection.project_id);
  const destination = project ?? detail.data;
  return (
    <View style={styles.destination}>
      <Text style={[styles.connectionMeta, styles.destinationLabel]}>
        Project:
      </Text>
      {destination ? (
        <ObjectIdentity style={layout.grow} numberOfLines={1}
          icon={iconSize => <ProjectIcon
              name={destination.name}
              imageUrl={destination.icon_url}
              symbol={destination.icon_symbol}
              themeColor={destination.icon_color}
              size={iconSize}
            />}>
            {destination.name}
        </ObjectIdentity>
      ) : (
        <Text style={styles.connectionMeta}>
          {detail.isLoading ? "Loading Project…" : "Project unavailable"}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  connectionTitle: {
    color: tokens.ink,
    fontFamily: "PoppinsSemibold",
    fontSize: 16,
    lineHeight: 24,
  },
  connectionMeta: { ...layout.muted, fontSize: 14, lineHeight: 20 },
  destinations: { gap: 8 },
  destinationLabel: { width: 56, flexShrink: 0 },
  connectionFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: tokens.gutter,
  },
  connectionStatus: { flexShrink: 1 },
  destination: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.gutter,
  },
  input: { backgroundColor: tokens.raisedSurface },
  appBar: { height: 64 },
  content: { paddingTop: tokens.gutter, gap: tokens.gap },
  heading: {
    color: tokens.ink,
    fontFamily: "PoppinsSemibold",
    fontSize: 18,
    lineHeight: 26,
  },
  group: { gap: tokens.gutter },
  reporting: { gap: 0 },
  reportingDescription: { ...layout.muted, fontSize: 14, lineHeight: 20, marginTop: -8 },
  connections: {
    gap: tokens.gutter,
    paddingTop: tokens.gap,
    borderTopWidth: 1,
    borderTopColor: tokens.border,
  },
  connection: {
    gap: tokens.gutter,
    padding: tokens.gutter,
    borderRadius: tokens.radius,
    backgroundColor: tokens.raisedSurface,
  },
  disconnect: { alignSelf: "flex-end" },
  key: {
    gap: tokens.gutter,
    padding: tokens.gutter,
    backgroundColor: tokens.raisedSurface,
  },
  token: { flexShrink: 1 },
});
