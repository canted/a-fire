import { expect, it } from "vitest";
import { roomWallMembers, roundResultMembers } from "../../../../frontend/src/features/rooms/wall/wallModel";
import type { RoomHome } from "../../../../frontend/src/lib/api/roomHome";
import type { WallDetail } from "../../../../frontend/src/lib/api/walls";
const content = { type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text: "Shared content" }] }] };
const result: WallDetail = {
  id: "1", roundId: "2", roomId: "3", title: "Round result", description: null, publishedAt: "2026-11-02", templateKey: "feedback",
  entries: [{ id: "a", entryId: "40", authorName: "Alice", authorAvatarUrl: null, available: true, content, format: "mixed_media", formatData: null, responseCount: 2, responseParticipants: [] },
    { id: "b", entryId: null, authorName: "Bob", authorAvatarUrl: null, available: false, content: null, format: "mixed_media", formatData: null, responseCount: 0, responseParticipants: [] }],
};
it("preserves every result position, including unavailable contributions, without live selection", () => {
  const members = roundResultMembers(result);
  expect(members.map(member => member.id)).toEqual(["a", "b"]);
  expect(members[1]).toEqual({ id: "b", name: "Bob", avatarUrl: null, available: false });
  expect(members[0].available && members[0].slots.map(slot => slot.entry.id)).toEqual(["40"]);
  const many = { ...result, entries: Array.from({ length: 7 }, (_, i) => ({ ...result.entries[0], id: String(i), entryId: String(i + 40) })) };
  expect(roundResultMembers(many)).toHaveLength(7);
});
it("never renders cached content for an unavailable result item", () => {
  const members = roundResultMembers({ ...result, entries: [{ ...result.entries[0], available: false }] });
  expect(members[0]).not.toHaveProperty("slots");
});
it("retains selected result content, shared context and response counts", () => {
  const shared = [{ source_reply_id: 5, source_shared_entry_id: 40, source_room_id: 3, source_author_id: 2, author_name: "Bob", content, format: "mixed_media" as const, format_data: null }];
  const members = roundResultMembers({ ...result, entries: [{ ...result.entries[0], room_statement: "My intent", shared_feedback: shared }] });
  const entry = members[0].available && members[0].slots[0].entry;
  expect(entry).toMatchObject({ id: "40", replyCount: 2, entry: { content, room_statement: "My intent", shared_feedback: shared } });
});
it("keeps empty live members and the existing limited context-slot policy", () => {
  const members: RoomHome["members"] = [{ membershipId: "10", userId: "1", username: "Alice", recentEntries: [
    { id: "40", createdAt: "2026-11-02", content, room_statement: "Current intent", replyCount: 1 },
    { id: "39", createdAt: "2026-11-01", content },
    { id: "38", createdAt: "2026-10-31", content },
  ] }, { membershipId: "11", userId: "2", username: "Bob", latestEntry: null }];
  const wall = roomWallMembers(members);
  expect(wall.map(member => member.id)).toEqual(["10", "11"]);
  expect(wall.map(member => member.userId)).toEqual(["1", "2"]);
  expect(wall[0].available && wall[0].slots.map(slot => [slot.kind, slot.entry.id])).toEqual([["entry", "39"], ["statement", "40"], ["entry", "40"]]);
  expect(wall[1]).toMatchObject({ available: true, slots: [] });
});
it("renders a starred reply even when shared feedback snapshots are empty", () => {
  const wall = roomWallMembers([{ membershipId: "10", userId: "1", username: "Alice", recentEntries: [{
    id: "40", createdAt: "2026-11-02", content, shared_feedback: [],
    savedResponses: [{ id: "50", entryId: "40", author: "Bob", authorAvatarUrl: "/api/v1/uploads/81/variants/avatarStripe40", text: "Keep the pause", savedAt: "2026-11-03", sourceTitle: "Saved reply" }],
  }] }]);
  expect(wall[0].available && wall[0].slots.map(slot => slot.kind)).toEqual(["entry", "feedback"]);
  expect(wall[0].available && wall[0].slots[1]).toMatchObject({ feedback: { authorAvatarUrl: "/api/v1/uploads/81/variants/avatarStripe40" } });
});

it("uses authorized Room member avatars for shared feedback snapshots", () => {
  const avatar = "/api/v1/uploads/81/variants/avatarStripe40";
  const wall = roomWallMembers([
    { membershipId: "10", userId: "1", username: "Alice", recentEntries: [{ id: "40", createdAt: "2026-11-02", content,
      shared_feedback: [{ source_reply_id: 50, source_shared_entry_id: 40, source_room_id: 3, source_author_id: 2, author_name: "Bob", content, format: "mixed_media", format_data: null }] }] },
    { membershipId: "11", userId: "2", username: "Bob", avatarUrl: avatar },
  ]);
  expect(wall[0].available && wall[0].slots[1]).toMatchObject({ feedback: { author: "Bob", authorAvatarUrl: avatar } });
});


it("puts only unseen posts on older entries beside their owner without duplicating current-entry counts", () => {
  const members: RoomHome["members"] = [
    { membershipId: "10", userId: "1", username: "Alice", latestEntry: { id: "40", content } },
    { membershipId: "11", userId: "2", username: "Bob", latestEntry: { id: "50", content } },
  ];
  const wall = roomWallMembers(members, { "40": 3, "39": 2, "38": 1, "49": 4, "99": 8 },
    { "40": "1", "39": "1", "38": "1", "49": "2", "99": "3" }, { "40": 1, "38": 1 });
  expect(wall.map(member => member.earlierUnseenCount)).toEqual([1, 0]);
  expect(wall[0].available && wall[0].slots[0].entry.unseenCount).toBe(3);
  expect(roomWallMembers(members)[0].earlierUnseenCount).toBe(0);
});


it("separates unseen entry content from unseen replies instead of highlighting both for reply-only updates", () => {
  const members: RoomHome["members"] = [
    { membershipId: "1", userId: "1", username: "Alex", latestEntry: { id: "10", content } },
    { membershipId: "2", userId: "2", username: "Maya", latestEntry: { id: "20", content } },
    { membershipId: "3", userId: "3", username: "Theo", latestEntry: { id: "30", content } },
  ];
  const wall = roomWallMembers(members, { "10": 2, "20": 1, "30": 3 }, {}, { "20": 1, "30": 1 });
  const entry = (i: number) => wall[i].available && wall[i].slots[0].entry;
  expect(entry(0)).toMatchObject({ unseenCount: 2, unseenEntryCount: 0, unseenReplyCount: 2 });
  expect(entry(1)).toMatchObject({ unseenCount: 1, unseenEntryCount: 1, unseenReplyCount: 0 });
  expect(entry(2)).toMatchObject({ unseenCount: 3, unseenEntryCount: 1, unseenReplyCount: 2 });
});
