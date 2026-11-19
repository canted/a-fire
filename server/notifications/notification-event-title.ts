type TitleEvent = {
  event_type: string;
  payload: unknown;
  room?: { name: string | null } | null;
};

export function notificationEventTitle(event: TitleEvent, actorName: string, recipient?: string) {
  const communityName = event.room?.name ?? "";
  const communitySuffix = communityName ? ` in ${communityName}` : "";
  if (event.event_type === "chat_message_saved_as_post") return `${actorName} saved a chat message${communitySuffix}`;
  if (event.event_type === "post_created") {
    return `${actorName} shared${communitySuffix}`;
  }
  if (event.event_type === "reply_created") {
    return `${actorName} replied${communitySuffix}`;
  }
  if (event.event_type === "mention") {
    return `${actorName} mentioned ${recipient || "you"}${communitySuffix}`;
  }
  if (event.event_type === "introduction_created") {
    return `${actorName} made an introduction${communitySuffix}`;
  }
  if (event.event_type === "chat_save_requested") {
    return `${actorName} asked to save a chat message${communitySuffix}`;
  }
  if (event.event_type === "chat_reply_created") {
    if (recipient) return `${actorName} replied in chat${communitySuffix}`;
    return `${actorName} replied to your post${communitySuffix}`;
  }
  if (event.event_type === "chat_message_created") {
    return `${actorName} messaged${communitySuffix}`;
  }
  if (event.event_type === "circle_member_invited") {
    return `${actorName} invited ${recipient || "you"} to ${communityName || (recipient ? "a Room" : "a Circle")}`;
  }
  if (event.event_type === "circle_knock_suggested") {
    return `${actorName} suggested ${recipient || "you"} knock on ${communityName || (recipient ? "a Room" : "a Circle")}`;
  }
  if (event.event_type === "circle_join_requested") {
    return `${actorName} asked to join ${communityName || (recipient ? "the Room" : "your Circle")}`;
  }
  if (event.event_type === "circle_join_approved") {
    return `${actorName} approved ${recipient ? `${recipient}’s` : "your"} request to join ${communityName || (recipient ? "a Room" : "a Circle")}`;
  }
  if (event.event_type === "round_reminder") {
    return `Reminder for ${eventActivityName(event)}`;
  }
  if (event.event_type === "round_phase_changed") {
    const milestone = (event.payload as { milestone?: string } | null)?.milestone;
    const activityName = eventActivityName(event);
    if (milestone === "round_completed") return `${activityName} is complete`;
    if (milestone === "submission_started") return `${activityName} is open`;
    if (milestone === "feedback_started") return `${activityName} is ready for responses`;
    return `${activityName} has an update`;
  }
  if (event.event_type === "round_deadline_approaching") {
    return `${eventActivityName(event)} is due soon`;
  }
  if (event.event_type === "round_contribution_removed") {
    return `${recipient ? `${recipient}’s` : "Your"} contribution was removed from ${eventActivityName(event)}`;
  }
  return "New activity";
}

function eventActivityName(event: TitleEvent) {
  const payload = event.payload as { activity_name?: unknown; round_name?: unknown } | null;
  const value = payload?.activity_name ?? payload?.round_name;
  return typeof value === "string" && value.trim() ? value.trim() : "The activity";
}
