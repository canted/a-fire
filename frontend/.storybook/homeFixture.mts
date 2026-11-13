import type { HomeSnapshot } from "../src/lib/homeModel";

export function homeFixture(taskCount = 4, feedback = true): HomeSnapshot {
  const author = { id: 1, username: "Rowan" };
  const project = { id: 42, name: "Evening studies", owner: author, participants: [], pending_participants: [], rooms: [], updated_at: "2026-11-07", icon_color: "yellow" };
  const prompts = ["Share the work you are developing.", "Read work and give feedback.", "Choose a piece to bring to the workshop.", "Leave space for another voice.", "Try a new direction."];
  return {
    today: "2026-11-07", contributions: [{ date: "2026-11-07", count: 3 }],
    roomDashboard: { newResponses: 2, activitiesJoined: 12, feedbackGiven: 24, entriesShared: 8 },
    recentRooms: [{ id: "7", name: "Music Workshop", unseenCount: 2 }], totalRoomUnseenCount: 2,
    rounds: prompts.slice(0, taskCount).map((prompt, index) => ({
      activityAt: `2026-11-0${7 - index}T12:00:00Z`, roomName: "Music Workshop", currentTask: { prompt },
      detail: {
        round: { id: String(index + 10), hostId: "1", name: `Workshop ${index + 1}`, prompt, status: "active", feedbackRequest: { reply_mode: "simple", requested_feedback_types: [], idea_guidance: null } },
        phase: "submission", viewerState: { role: "participant", status: "active", canJoin: false, canSubmit: true, canReview: false, canFollow: false },
        participants: [], reviewers: [], followers: [], submissions: [],
        feedbackSummary: { submittedCount: 0, reviewedCount: 0, replyCount: 0 }, feedbackProgress: { givenCount: 0, totalCount: 0 },
      },
    })),
    recentFeedback: feedback ? { replyId: 401, entryId: 301, roomName: "Music Workshop", activityAt: "2026-11-01T12:00:00Z", author: { username: "Maya" }, preview: "Keep the pause before the final line. The space around the melody gives the ending room to settle. I kept returning to the softer notes in the middle, where the rhythm feels less predictable. Could you leave that phrase open a little longer?" } : null,
    recentProjects: [{ project, entry: null }],
    recentEntries: prompts.slice(0, 4).map((intent, index) => ({ project, entry: {
      id: 201 + index, kind: "material", author, created_at: "2026-11-07", updated_at: "2026-11-07", intent,
      content: { type: "doc", content: [] }, format: "mixed_media", can_edit: true, can_share: true, submissions: [],
    } })),
  };
}
