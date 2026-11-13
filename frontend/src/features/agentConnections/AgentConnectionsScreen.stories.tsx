import { useState } from "react";
import { SWRConfig, unstable_serialize } from "swr";
import { unstable_serialize as serializePages } from "swr/infinite";
import type { ProjectListPage } from "../../lib/api/projects";
import type { AgentConnection } from "../../lib/api/agentConnections";
import { AgentConnectionsScreen } from "./AgentConnectionsScreen";

export default {
  title: "Expo/Profiles/Agent Connections",
  component: AgentConnectionsScreen,
};
const projects: ProjectListPage = {
  nextCursor: null,
  projects: [
    {
      id: 1,
      name: "Daily music",
      owner: { id: 1, username: "Alex" },
      participants: [],
      pending_participants: [],
      rooms: [],
      updated_at: "2026-11-05T12:00:00Z",
      viewer_participation: "owner",
    },
  ],
};
const connections: AgentConnection[] = [
  {
    id: "preview-connection",
    project_id: 1,
    room_id: 2,
    name: "My Codex",
    reporting_consent: false,
    expires_at: "2099-12-05T12:00:00Z",
    revoked_at: null,
  },
];
function Fixture({
  empty = false,
  outsidePage = false,
  multiple = false,
  long = false,
  states = false,
}: {
  empty?: boolean;
  outsidePage?: boolean;
  multiple?: boolean;
  long?: boolean;
  states?: boolean;
}) {
  const page = empty
    ? { projects: [], nextCursor: null }
    : long
      ? {
          ...projects,
          projects: projects.projects.map((project) => ({
            ...project,
            name: "Field recordings and unfinished sketches from the residency",
          })),
        }
      : projects;
  const listedConnections: AgentConnection[] = states
    ? [
        connections[0],
        {
          ...connections[0],
          id: "expired",
          name: "Previous studio connection",
          expires_at: "2020-01-01T00:00:00Z",
        },
        {
          ...connections[0],
          id: "disconnected",
          name: "Former assistant",
          revoked_at: "2020-01-01T00:00:00Z",
        },
      ]
    : multiple
      ? [
          ...connections,
          {
            ...connections[0],
            id: "second-connection",
            name: "Studio assistant",
            room_id: null,
          },
        ]
      : connections;
  const visibleConnections = long
    ? listedConnections.map((connection) => ({
        ...connection,
        name: `${connection.name} for the November recording and collaboration sessions`,
      }))
    : listedConnections;
  const getKey = () => ["projects", null, "page", ""];
  const [cache] = useState(
    () =>
      new Map<string, object>([
        [
          serializePages(getKey),
          { data: [page], isLoading: false, isValidating: false },
        ],
        [
          unstable_serialize(getKey()),
          { data: page, isLoading: false, isValidating: false },
        ],
      ]),
  );
  return (
    <SWRConfig
      value={{
        provider: () => cache,
        isPaused: () => true,
        revalidateOnMount: false,
        revalidateOnFocus: false,
        fallback: {
          [unstable_serialize(getKey())]: page,
          [serializePages(getKey)]: [page],
          "agent-connections": empty ? [] : visibleConnections,
          rooms: {
            rooms: [
              {
                id: 2,
                name: long
                  ? "The listening and shared practice room for November"
                  : "Listening room",
              },
            ],
          },
          ...(outsidePage
            ? {
                "agent-connections": [{ ...connections[0], project_id: 9 }],
                [unstable_serialize(["project", "9"])]: {
                  ...projects.projects[0],
                  id: 9,
                  name: "Archive recordings",
                  can_edit: true,
                  can_add_material: true,
                  entries: [],
                },
              }
            : {}),
        },
      }}
    >
      <AgentConnectionsScreen />
    </SWRConfig>
  );
}
export const Ready = () => <Fixture />;
export const NoProjects = () => <Fixture empty />;
export const ProjectOutsideLoadedPage = () => <Fixture outsidePage />;
export const MultipleConnections = () => <Fixture multiple />;

export const LongNames = () => <Fixture multiple long />;
export const ConnectionStates = () => <Fixture states />;
