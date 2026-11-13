import { useState, useContext, useLayoutEffect, type ReactNode } from "react";
import { SWRConfig, unstable_serialize } from "swr";
import { unstable_serialize as serializePages } from "swr/infinite";
import { StorySearchParamsProvider } from "../../.storybook/routerFixture";
import { StoryTheme } from "../../.storybook/StoryTheme";
import { setThemeRoute, setThemePreference } from "../hooks/useTheme.web";
import { homeFixture } from "../../.storybook/homeFixture.mjs";
import { AudioSession, EntryComposer } from "./BottomToolbar.stories";
import { HomeScreen } from "../features/home/HomeScreen";
import { ActivityScreen } from "../features/home/ActivityScreen";
import { ProjectScreen } from "../features/projects/ProjectScreen";
import { ProjectsScreen } from "../features/projects/ProjectsScreen";
import { AllRoomsScreen } from "../features/rooms/AllRoomsScreen";
import { OpenFromHome, ReadingAndTyping } from "../features/rooms/RoomScreen.stories";
import { DetailsOverChat, ShelfOverChat } from "../features/rooms/RoomWorkspace.stories";
import { VisitorReadOnly, SharedEntryFeedback } from "../features/entries/EntryRepliesScreen.stories";
import { RoundContribution } from "../features/rounds/RoundContribution";
import { RoundFormScreen } from "../features/rounds/RoundFormScreen";
import { normalizeFeedbackRequest } from "../lib/feedback";
import { projectTimelineKey } from "../lib/projectTimeline";
import type { ProjectDetail, ProjectEntryPage } from "../lib/api/projectEntries";
import type { RoomPayload } from "../lib/api/rooms";
import type { RoundDetail as RoundDetailData } from "../lib/api/rounds";

import { CreateProjectScreen } from "../features/projects/CreateProjectScreen";
import { CreateRoomScreen } from "../features/rooms/CreateRoomScreen";
import { ProjectMembersScreen } from "../features/projects/ProjectMembersScreen";
import { RoomSettingsScreen } from "../features/roomSettings/RoomSettingsScreen";
import { RoomNotesScreen } from "../features/notes/RoomNotesScreen";
import { RoundHistoryScreen } from "../features/rooms/RoundHistoryScreen";
import { NotificationPreferencesScreen } from "../features/notifications/NotificationPreferencesScreen";
import { ProfilesScreen } from "../features/profile/ProfilesScreen";
import { NoticesScreen } from "../features/notices/NoticesScreen";
import { PasskeysScreen } from "../features/auth/PasskeysScreen";
import { MemberScreen } from "../features/members/MemberScreen";
import { MemberIntroductionsScreen } from "../features/members/MemberIntroductionsScreen";
import { RoomProjectSharesScreen } from "../features/projects/RoomProjectSharesScreen";
import { EntryProjectScreen } from "../features/entries/EntryProjectScreen";
import { Ready as Connections } from "../features/agentConnections/AgentConnectionsScreen.stories";
import { Ready as Authorization } from "../features/agentConnections/AgentAuthorizationScreen.stories";

import { ThreadScreen } from "../features/rooms/ThreadScreen";
import { RoundScreen } from "../features/rounds/RoundScreen";
import { NoteScreen } from "../features/notes/NoteScreen";
import { RoomEntryScreen } from "../features/projects/RoomEntryScreen";

export default { title: "Expo/Interface/Session indicator", parameters: { layout: "fullscreen" } };
const room: RoomPayload = { id: 101, name: "Small hours studio", owner_id: 1, porosity: "closed", access: {
  kind: "member", can_manage: true, can_create_adjacent_room: true, can_view_notes: true, can_write_wall: true, can_participate_rounds: true,
} };
const project: ProjectDetail = { id: 42, name: "Daily music", owner: { id: 1, username: "Alex" },
  participants: [], pending_participants: [], rooms: [], updated_at: "2026-11-10T12:00:00Z", viewer_participation: "owner",
  can_edit: true, can_add_material: true, entries: [{ id: 301, kind: "material", author: { id: 1, username: "Alex" },
    created_at: "2026-11-10T12:00:00Z", updated_at: "2026-11-10T12:00:00Z", format: "mixed_media", format_data: { title: "Evening sketch" },
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Leaving room between the phrases. I want to come back to the ending after a little distance." }] }] },
    can_edit: true, can_share: true, submissions: [],
  }],
};
const detail: RoundDetailData = { round: { id: "1", roomId: "101", hostId: "1", name: "Small hours", prompt: "Bring a work in progress and listen for what it needs next.",
  status: "active", templateKey: "feedback", feedbackRequest: normalizeFeedbackRequest() }, phase: "submission",
  viewerState: { role: "participant", status: "active", canJoin: false, canReview: false, canFollow: true, canSubmit: true },
  participants: [], reviewers: [], followers: [], submissions: [], feedbackSummary: { submittedCount: 0, reviewedCount: 0, replyCount: 0 }, feedbackProgress: { givenCount: 0, totalCount: 0 },
};
function Fixture({ children, params = {} }: { children: ReactNode; params?: Record<string, string> }) {
  const theme = useContext(StoryTheme);
  useLayoutEffect(() => { setThemeRoute("/app"); setThemePreference(theme); }, [theme]);
  const [cache] = useState(() => new Map());
  const timeline: ProjectEntryPage = { entries: project.entries, nextCursor: null };
  const getTimelineKey = (index: number, previous: ProjectEntryPage | null) => projectTimelineKey("42", true, params.entryId, index, previous);
  const projectPage = { projects: [project], nextCursor: null };
  const getProjectsKey = (index: number) => index ? null : ["projects", null, "page", ""];
  const fallback = Object.fromEntries([
    [unstable_serialize(["home", Intl.DateTimeFormat().resolvedOptions().timeZone]), homeFixture(2, true)],
    [unstable_serialize(["project", "42"]), project],
    [unstable_serialize(getTimelineKey(0, null)), timeline], [serializePages(getTimelineKey), [timeline]],
    [unstable_serialize(getProjectsKey(0)), projectPage], [serializePages(getProjectsKey), [projectPage]],
    ["rooms", { rooms: [room] }], ["memberships", { user: { id: 1, username: "Alex" }, memberships: [] }],
    [unstable_serialize(["managed-room", "101"]), room],
    [unstable_serialize(["managed-room-members", "101"]), { members: [] }],
    [unstable_serialize(["room", "101", "member"]), room],
    [unstable_serialize(["room-members", "101", "member"]), { members: [] }],
    [unstable_serialize(["room-adjacent-rooms", "101", "member"]), { parent: null, adjacent_rooms: [], can_create: false }],
    [unstable_serialize(["room-introduction-pairs", "101", "member"]), { pairs: [] }],
    [unstable_serialize(["room-walls", "101", "member"]), { walls: [] }],
    [unstable_serialize(["activity", "1"]), detail],
  ]);
  const member = { id: "2", userId: "2", viewerUserId: "1", username: "Maya", displayUsername: "Maya", isCurrentUser: false,
    roomId: "101", roomName: room.name, introductionOverview: null, projects: [], entries: [], pagination: { page: 1, perPage: 20, nextPage: null } };
  const seedPages = (key: readonly unknown[], data: unknown) => { fallback[unstable_serialize(key)] = data; fallback[serializePages(() => key)] = [data]; };
  seedPages(["notification-inbox", null], { items: [], highlightAfter: new Date(), visitSeenThroughAt: new Date(), nextCursor: null });
  seedPages(["room-member-posts", "101", "2", ""], member);
  seedPages(["room-member-introductions", "101", "2", "", ""], { ...member, introductions: [], nextCursor: null });
  seedPages(["room-project-shares", "301", null], { project: { name: project.name }, room: { id: 101, name: room.name }, items: [], nextCursor: null });
  const message = { id: 11, kind: "message", body: "The quiet space before the ending is working beautifully.", created_at: "2026-11-10T12:00:00Z", client_nonce: null, author: { id: 2, display_username: "Maya" }, masked_author: null };
  seedPages(["thread-replies", "101", "11", 0], { message_id: 11, replies: [], next_cursor: null });
  Object.assign(fallback, Object.fromEntries([
    [unstable_serialize(["thread-message", "101", "11"]), message],
    [unstable_serialize(["thread-context", "101"]), { messages: [message], next_cursor: null }],
    [unstable_serialize(["page", "501"]), { id: 501, title: "Listening notes", icon: null, room_id: 101, parent_id: null, content: project.entries[0].content, version: 1, can_manage: true }],
    [unstable_serialize(["notification-preferences"]), []], ["passkeys", { passkeys: [] }],
    [unstable_serialize(["page-tree", "101"]), { room_id: 101, pages: [] }],
    [unstable_serialize(["managed-room-joins", "101"]), { join_requests: [] }],
    [unstable_serialize(["managed-room-knocks", "101"]), { knocks: [] }],
    [unstable_serialize(["managed-room-deliveries", "101"]), { items: [] }],
    [unstable_serialize(["managed-room-prompts", "101"]), { room_prompt: "", default_prompt: "Share something you are working on.", members: [] }],
    [unstable_serialize(["post", "301"]), { entry: { id: 301, room_id: 101, project_id: 42, user: { id: 1, username: "Alex" }, content: project.entries[0].content, format: "mixed_media", status: "published" }, replies: { data: [], pagination: { page: 1, per_page: 20, next_page: null } } }],
  ]));
  for (const [key, data] of Object.entries(fallback)) if (!cache.has(key)) cache.set(key, { data });
  return <AudioSession><SWRConfig value={{ provider: () => cache, fallback, isPaused: () => true, revalidateOnMount: false, revalidateOnFocus: false, revalidateOnReconnect: false }}>
    <StorySearchParamsProvider params={params}>{children}</StorySearchParamsProvider>
  </SWRConfig></AudioSession>;
}
export const Home = () => <Fixture><HomeScreen /></Fixture>;
export const Activity = () => <Fixture><ActivityScreen /></Fixture>;
export const Project = () => <Fixture params={{ projectId: "42" }}><ProjectScreen /></Fixture>;
export const ProjectEntry = () => <Fixture params={{ projectId: "42", entryId: "301" }}><ProjectScreen /></Fixture>;
export const Projects = () => <Fixture><ProjectsScreen /></Fixture>;
export const Rooms = () => <Fixture><AllRoomsScreen /></Fixture>;
export const Room = () => <AudioSession><OpenFromHome /></AudioSession>;
export const Chat = () => <AudioSession><ReadingAndTyping /></AudioSession>;
export const RoomDetails = () => <AudioSession><DetailsOverChat /></AudioSession>;
export const RoomShelf = () => <AudioSession><ShelfOverChat /></AudioSession>;
export const ReadOnlyReplies = () => <AudioSession><VisitorReadOnly /></AudioSession>;
export const Feedback = () => <Fixture params={{ roundId: "1", roomId: "101" }}><RoundScreen /></Fixture>;
export const ContributionChoice = () => <Fixture><RoundContribution detail={detail} kind="submission" done={() => {}} /></Fixture>;
export const RoundForm = () => <Fixture params={{ roomId: "101", templateKey: "feedback" }}><RoundFormScreen /></Fixture>;

export const CreateProject = () => <Fixture><CreateProjectScreen /></Fixture>;
export const ProjectSettings = () => <Fixture params={{ projectId: "42" }}><CreateProjectScreen /></Fixture>;
export const CreateRoom = () => <Fixture><CreateRoomScreen /></Fixture>;
export const ProjectMembers = () => <Fixture params={{ projectId: "42" }}><ProjectMembersScreen /></Fixture>;
export const RoomSettings = () => <Fixture params={{ roomId: "101" }}><RoomSettingsScreen /></Fixture>;
export const RoomNotes = () => <Fixture params={{ roomId: "101" }}><RoomNotesScreen /></Fixture>;
export const RoundHistory = () => <Fixture params={{ roomId: "101" }}><RoundHistoryScreen /></Fixture>;
export const Notifications = () => <Fixture><NotificationPreferencesScreen /></Fixture>;
export const Profiles = () => <Fixture><ProfilesScreen /></Fixture>;
export const Notices = () => <Fixture><NoticesScreen /></Fixture>;
export const Passkeys = () => <Fixture><PasskeysScreen /></Fixture>;
export const Member = () => <Fixture params={{ roomId: "101", memberUserId: "2" }}><MemberScreen /></Fixture>;
export const Introductions = () => <Fixture params={{ roomId: "101", memberUserId: "2" }}><MemberIntroductionsScreen /></Fixture>;
export const SharedProject = () => <Fixture params={{ entryId: "301" }}><RoomProjectSharesScreen /></Fixture>;
export const EntryProject = () => <Fixture params={{ entryId: "301" }}><EntryProjectScreen /></Fixture>;
export const AgentConnections = () => <AudioSession><Connections /></AudioSession>;
export const AgentAuthorization = () => <AudioSession><Authorization /></AudioSession>;

export const Thread = () => <Fixture params={{ roomId: "101", messageId: "11" }}><ThreadScreen /></Fixture>;
export const RoundDetail = () => <Fixture params={{ roundId: "1", roomId: "101" }}><RoundScreen /></Fixture>;
export const NotePreview = () => <Fixture params={{ pageId: "501" }}><NoteScreen /></Fixture>;
export const RoomEntry = () => <Fixture params={{ roomId: "101", sourceRequest: "preview-room-entry" }}><RoomEntryScreen /></Fixture>;

export const Replies = () => <EntryComposer />;

export const SharedEntryFeedbackPlaying = () => <AudioSession><SharedEntryFeedback /></AudioSession>;
