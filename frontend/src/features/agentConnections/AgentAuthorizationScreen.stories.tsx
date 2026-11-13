import { useState } from "react";
import { SWRConfig, unstable_serialize } from "swr";
import { unstable_serialize as serializePages } from "swr/infinite";
import { StorySearchParamsProvider } from "../../../.storybook/routerFixture";
import type { ProjectListPage } from "../../lib/api/projects";
import { AgentAuthorizationScreen } from "./AgentAuthorizationScreen";

export default {
  title: "Expo/Profiles/Agent Authorization",
  component: AgentAuthorizationScreen,
};
const project: ProjectListPage["projects"][number] = {
  id: 1,
  name: "Daily music",
  owner: { id: 1, username: "Alex" },
  participants: [],
  pending_participants: [],
  rooms: [],
  updated_at: "2026-11-05T12:00:00Z",
  viewer_participation: "owner",
};
function Fixture({
  state = "ready",
  long = false,
  many = false,
}: {
  state?: "ready" | "empty" | "unavailable" | "loading";
  long?: boolean;
  many?: boolean;
}) {
  const getKey = () => ["projects", null, "page", ""];
  const page: ProjectListPage = {
    projects:
      state === "empty"
        ? []
        : [
            {
              ...project,
              name: long
                ? "Field recordings and unfinished sketches from the November residency"
                : project.name,
            },
          ],
    nextCursor: null,
  };
  if (many)
    page.projects = [
      "Daily music",
      "Field recordings",
      "Piano sketches",
      "Studio notes",
      "Winter songs",
      "Sound experiments",
      "Live recordings",
      "Collaborations",
    ].map((name, index) => ({ ...project, id: index + 1, name }));
  const roomChoices = many
    ? [
        "Listening room",
        "Song circle",
        "Sound and space",
        "Works in progress",
        "Weekly practice",
        "Open studio",
        "Feedback circle",
        "Collaborators",
      ].map((name, index) => ({ id: index + 1, name }))
    : [{ id: 2, name: "Listening room" }];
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
        ...(state === "loading"
          ? [
              [
                "/v1/agent-authorization/preview-request",
                { isLoading: true, isValidating: true },
              ] as [string, object],
            ]
          : []),
      ]),
  );
  return (
    <StorySearchParamsProvider
      params={state === "unavailable" ? {} : { request: "preview-request" }}
    >
      <SWRConfig
        value={{
          provider: () => cache,
          isPaused: () => true,
          revalidateOnMount: false,
          revalidateOnFocus: false,
          fallback: {
            ...(state === "loading"
              ? {}
              : {
                  "/v1/agent-authorization/preview-request": {
                    client_name: "Codex",
                    callback_origin: "http://127.0.0.1:61774",
                    scope: "project:capture",
                  },
                }),
            [unstable_serialize(getKey())]: page,
            [serializePages(getKey)]: [page],
            rooms: { rooms: roomChoices },
          },
        }}
      >
        <AgentAuthorizationScreen />
      </SWRConfig>
    </StorySearchParamsProvider>
  );
}
export const Ready = () => <Fixture />;
export const LongProjectName = () => <Fixture long />;
export const NoProjects = () => <Fixture state="empty" />;
export const RequestUnavailable = () => <Fixture state="unavailable" />;
export const LoadingRequest = () => <Fixture state="loading" />;

export const ManyChoices = () => <Fixture many />;
