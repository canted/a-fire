import { appRoutes } from "./appRoutes";
import type { HomeOverview } from "./api/home";
import type { RoundDetail } from "./api/rounds";
import type { ProjectEntry, ProjectSummary } from "./api/projectEntries";
import { activityWaitingMessage, currentActivityActions } from "./roundActions";

/** Home reads a viewer-specific snapshot; personal activity and contributions are distinct from edits. */
export type HomeSnapshot = Omit<HomeOverview, "recentProjects"> & {
  /** YYYY-MM-DD in the viewer's timezone; contribution dates use that same timezone. */
  recentFeedback?: { replyId: number; entryId: number; roomName: string; preview: string; roomId?: string; activityAt?: string; author?: { username: string; avatarUrl?: string | null } | null } | null;
  featuredRoundId?: string;
  rounds: Array<{ activityAt?: string; roomName: string; detail: RoundDetail; currentTask?: { prompt: string; image?: { src: string; alt: string; width?: number; height?: number } } }>;
  /** Order by the viewer's latest published entry or kept feedback, excluding drafts/edits. */
  recentEntries?: Array<{ project: ProjectSummary; entry: ProjectEntry }>;
  recentProjects: Array<{ project: ProjectSummary; entry: ProjectEntry | null }>;
  /** Per-local-day additions: published entries and kept feedback; excludes edits. */
  activityNextCursor?: string | null;
  activityEntries?: Array<{ id: number; projectId: number; projectName: string; date: string; kind: "material" | "feedback"; label: string }>;
  contributions: Array<{ date: string; count: number }>;
};

export function homeActivityPriorities(activities: HomeSnapshot["rounds"]) {
  return activities.filter(({ detail }) => detail.round.status === "active" && detail.phase !== "complete")
    .map(item => ({ ...item, actions: currentActivityActions(item.detail), joined: item.detail.viewerState.status === "active" && ["participant", "reviewer"].includes(item.detail.viewerState.role || "") }))
    .sort((a, b) => activityTime(b.activityAt) - activityTime(a.activityAt));
}

/** Calendar days, not stacked totals. A week is a column, Monday is its first cell. */
export function contributionCalendar(today: string, contributions: HomeSnapshot["contributions"], weeks = 8) {
  const end = new Date(`${today}T12:00:00Z`);
  const mondayIndex = (end.getUTCDay() + 6) % 7;
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - mondayIndex - (weeks - 1) * 7);
  const counts = new Map(contributions.map(day => [day.date, day.count]));
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    const date = day.toISOString().slice(0, 10);
    return { date, count: Math.max(0, counts.get(date) || 0), future: date > today };
  });
}

/** Both histogram views share a year-wide scale so a day's tint stays consistent. */
export function activityDarknessScale(today: string, contributions: HomeSnapshot["contributions"]) {
  const days = today ? contributionCalendar(today, contributions, 53) : [];
  const maximum = Math.max(1, ...days.filter(day => !day.future).map(day => day.count));
  return (count: number) => `${25 + 75 * Math.max(0, count) / maximum}%`;
}

/** The compact Home task and its destination are shared across presentations. */
export function homeFeaturedTask(data: Pick<HomeSnapshot, "rounds" | "featuredRoundId" | "recentRooms">) {
  return homeRoomTasks(data)[0];
}

/** Current tasks follow activity recency; the old featured Round boost is ignored. */
export function homeRoomTasks(data: Pick<HomeSnapshot, "rounds" | "featuredRoundId" | "recentRooms">) {
  const prioritized = homeActivityPriorities(data.rounds);
  return prioritized.map(item => {
    const avatar = data.recentRooms.find(roomDetails => roomDetails.name === item.roomName)?.avatarUrl;
    const canJoin = !item.joined && item.detail.viewerState.canJoin;
    return {
      key: `activity-${item.detail.round.id}`, activityAt: item.activityAt, roomId: item.detail.round.roomId, canJoin, title: item.detail.round.name,
      name: item.roomName, avatar,
      text: item.joined && !item.actions.length ? activityWaitingMessage(item.detail) : item.currentTask?.prompt || item.detail.round.prompt || item.detail.round.name,
      image: item.currentTask?.image || (canJoin && avatar ? { src: avatar, alt: '' } : undefined),
      isRoomImage: !item.currentTask?.image && canJoin && Boolean(avatar),
      href: appRoutes.round(item.detail.round.id),
    };
  });
}

function activityTime(value?: string) {
  const parsed = value ? Date.parse(value) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

/** All Home Room tiles compete on activity recency; content type grants no priority. */
export function homeRoomHighlights(data: Pick<HomeSnapshot, "rounds" | "recentRooms" | "recentFeedback">, invitations?: { count: number; activityAt?: string }) {
  const tasks = homeRoomTasks(data);
  const items = [
    ...(invitations?.count ? [{ kind: "invitations" as const, key: "room-invitations", activityAt: invitations.activityAt, count: invitations.count }] : []),
    ...(data.recentFeedback ? [{ kind: "feedback" as const, key: `reply-${data.recentFeedback.replyId}`, activityAt: data.recentFeedback.activityAt, feedback: data.recentFeedback }] : []),
    ...tasks.map(task => ({ kind: "round" as const, key: task.key, activityAt: task.activityAt, task })),
    ...data.recentRooms.filter(room => {
      const represented = tasks.filter(task => task.roomId ? task.roomId === room.id : task.name === room.name).map(task => task.activityAt);
      const feedback = data.recentFeedback;
      if (feedback && (feedback.roomId ? feedback.roomId === room.id : feedback.roomName === room.name)) represented.push(feedback.activityAt);
      return !represented.length || activityTime(room.activityAt) > Math.max(...represented.map(activityTime));
    })
      .slice(0, 3).map(room => ({ kind: "room" as const, key: `room-${room.id}`, activityAt: room.activityAt, room })),
  ];
  return items.sort((a, b) => activityTime(b.activityAt) - activityTime(a.activityAt)).slice(0, 5);
}
