import { plainTextFromTiptap } from "../../../lib/tiptap";
import type { EntryPreview } from "../../../lib/api/roomEntryPreviews";
import type { RoomHome } from "../../../lib/api/roomHome";
import type { WallDetail } from "../../../lib/api/walls";
import { selectWallProcess, type WallProcessEntry, type WallProcessSlot } from "./selectWallProcess";

export type WallMemberModel = {
  id: string;
  userId?: string;
  name: string;
  avatarUrl?: string | null;
  earlierUnseenCount?: number;
} & ({ available: true; slots: WallProcessSlot[] } | { available: false });

export function roomProcessEntry(entry: EntryPreview, memberAvatars: ReadonlyMap<string, string | null | undefined> = new Map()): WallProcessEntry {
  const date = entry.createdAt ?? "";
  return {
    id: entry.id, project: "", date,
    dateLabel: date ? new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "",
    replyCount: entry.replyCount ?? 0, replyParticipants: entry.replyParticipants ?? [],
    statement: entry.room_statement || undefined,
    savedResponses: [...(entry.shared_feedback?.map((feedback, index) => ({
      id: String(feedback.source_reply_id ?? index), entryId: entry.id, author: feedback.author_name,
      authorAvatarUrl: memberAvatars.get(String(feedback.source_author_id)) ?? null,
      text: plainTextFromTiptap(feedback.content) || "Shared media feedback", savedAt: date, sourceTitle: "Shared feedback",
    })) ?? []), ...(entry.savedResponses ?? [])],
    entry: { content: entry.content, format: entry.format ?? "mixed_media", format_data: entry.formatData ?? null },
  };
}

/** Live selection may allocate recent entry, statement and feedback context slots. */
export function roomWallMembers(members: RoomHome["members"], unseenEntries: RoomHome["unseenEntries"] = {}, unseenEntryAuthors: RoomHome["unseenEntryAuthors"] = {}, unseenPostEntries: RoomHome["unseenPostEntries"] = {}): WallMemberModel[] {
  const memberAvatars = new Map(members.map(member => [member.userId, member.avatarUrl]))
  const wall: WallMemberModel[] = members.map(member => ({ id: member.membershipId, userId: member.userId, name: member.username,
    avatarUrl: member.avatarUrl, available: true,
    slots: selectWallProcess((member.recentEntries ?? (member.latestEntry ? [member.latestEntry] : [])).map(entry => ({ ...roomProcessEntry(entry, memberAvatars), unseenCount: unseenEntries[entry.id] ?? 0, unseenEntryCount: unseenPostEntries[entry.id] ?? 0, unseenReplyCount: Math.max(0, (unseenEntries[entry.id] ?? 0) - (unseenPostEntries[entry.id] ?? 0)) }))),
  }));
  const visible = new Set(wall.flatMap(member => member.available ? member.slots.filter(slot => slot.kind === "entry").map(slot => slot.entry.id) : []));
  return wall.map(member => ({ ...member, earlierUnseenCount: Object.entries(unseenPostEntries).reduce((sum, [id, count]) =>
    sum + (!visible.has(id) && unseenEntryAuthors[id] === member.userId ? Math.max(0, count) : 0), 0) }));
}
/** A result's selection and order are authoritative: never reselect by recency. */
export function roundResultMembers(result: WallDetail): WallMemberModel[] {
  return result.entries.map(item => {
    const identity = { id: item.id, name: item.authorName, avatarUrl: item.authorAvatarUrl };
    if (!item.available || !item.entryId || !item.content) return { ...identity, available: false };
    const entry: WallProcessEntry = { id: item.entryId, project: "", date: result.publishedAt, dateLabel: "",
      replyCount: item.responseCount, replyParticipants: item.responseParticipants,
      entry: { content: item.content, format: item.format, format_data: item.formatData,
        room_statement: item.room_statement, shared_feedback: item.shared_feedback },
    };
    return { ...identity, available: true, slots: [{ kind: "entry", entry }] };
  });
}
