import { describe, expect, it, vi } from "vitest";
import { projectTimelineRows, projectTimelineGroups, projectTimelineEntries, projectTimelineKey, projectCopyKey, projectCopies, projectSharedRooms } from "../../frontend/src/lib/projectTimeline";
import { fetchProjectEntryPage, type ProjectEntry, type ProjectEntryPage } from "../../frontend/src/lib/api/projectEntries";

const entry = (id: number, intent: string): ProjectEntry => ({ id, intent, kind: "material", author: { id: 1, username: "Owner" }, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", content: { type: "doc", content: [] }, format: "mixed_media", can_edit: true, can_share: true, submissions: [] });
describe("Project timeline paging contract", () => {
  it("scopes copy pages to the selected source and suppresses retained copies on access errors", () => {
    const page = { submissions: [{ id: 9, room_id: 4, room_name: "Room", reply_count: 1 }], nextCursor: "next" };
    expect(projectCopyKey("7", "42", true, 1, page)).toEqual(["project", "7", "copies", "42", "next"]);
    expect(projectCopyKey("7", undefined, true, 0, null)).toBeNull();
    expect(projectCopyKey("7", "42", false, 0, null)).toBeNull();
    expect(projectCopies([page,page], true)).toHaveLength(1);
    expect(projectCopies([page], false)).toEqual([]);
  });
  it("scopes pages to Project and direct Entry and stops at the final page", () => {
    expect(projectTimelineKey("7", false, undefined, 0, null)).toBeNull();
    expect(projectTimelineKey("7", true, undefined, 0, null)).toEqual(["project", "7", "timeline", null, null, "recent"]);
    expect(projectTimelineKey("7", true, "42", 1, { entries: [], nextCursor: "next" })).toEqual(["project", "7", "timeline", "42", "next"]);
    expect(projectTimelineKey("7", true, "42", 1, { entries: [], nextCursor: null })).toBeNull();
  });
  it("deduplicates page overlaps in stable order and hides retained data on loss of access", () => {
    const pages: ProjectEntryPage[] = [{ entries: [entry(1,"first"),entry(2,"old")], nextCursor: "next" }, { entries: [entry(2,"updated"),entry(3,"last")], nextCursor: null }];
    expect(projectTimelineEntries(pages,true).map(value => [value.id,value.intent])).toEqual([[1,"first"],[2,"updated"],[3,"last"]]);
    expect(projectTimelineEntries(pages,false)).toEqual([]);
  });
  it("passes cursor and direct Entry scope through the canonical API client", async () => {
    const get = vi.fn().mockResolvedValue({ entries: [], nextCursor: null });
    await fetchProjectEntryPage({ get }, 7, "cursor", "42");
    expect(get).toHaveBeenCalledWith("/v1/projects/7/entries?cursor=cursor&entry_id=42");
  });
});

it("places saved replies under their exact loaded share without losing unmatched feedback", () => {
  const source = { ...entry(1, "Source"), submissions: [{ id: 10, room_id: 7, room_name: "Studio", reply_count: 2 }] };
  const saved = { ...entry(2, "Saved"), kind: "feedback" as const, source_entry_id: 1, source_shared_entry_id: 10 };
  const otherShare = { ...saved, id: 3, source_shared_entry_id: 11 };
  const orphan = { ...saved, id: 4, source_entry_id: 99 };
  const groups = projectTimelineGroups([source, saved, otherShare, orphan]);
  expect(groups.map(group => group.entry.id)).toEqual([1, 3, 4]);
  expect(groups[0].savedReplies).toEqual([saved]);
  expect(projectTimelineGroups([saved])[0]).toEqual({ entry: saved, savedReplies: [] });
});


it("shows each shared Room once and retains automation from any copy", () => {
  const latest = { id: 20, room_id: 7, room_name: "Studio", reply_count: 0, automated_creation: false };
  const older = { ...latest, id: 10, automated_creation: true };
  const other = { id: 30, room_id: 8, room_name: "Workshop", reply_count: 1, automated_creation: false };
  expect(projectSharedRooms([latest, older, other])).toEqual([{ ...latest, automated_creation: true }, other]);
  expect(projectSharedRooms([])).toEqual([]);
});

describe("chronological Project connections", () => {
  const source = entry(1, "Source");
  const reply = { ...entry(3, "Reply"), kind: "feedback" as const, source_entry_id: 1 };
  it("connects adjacent replies and then their source without changing order", () => {
    const rows = projectTimelineRows([{ ...reply, id: 4 }, reply, source]);
    expect(rows.map(row => row.entry.id)).toEqual([4, 3, 1]);
    expect(rows.map(row => row.connected)).toEqual([false, true, true]);
  });
  it("does not connect across unrelated intervening work", () => {
    const rows = projectTimelineRows([reply, entry(2, "Newer work"), source]);
    expect(rows.map(row => row.entry.id)).toEqual([3, 2, 1]);
    expect(rows.every(row => !row.connected)).toBe(true);
  });
  it("does not connect unrelated sources or project-level messages", () => {
    const rows = projectTimelineRows([reply, { ...reply, id: 5, source_entry_id: 4 }, { ...reply, id: 6, source_entry_id: null }, source]);
    expect(rows.every(row => !row.connected)).toBe(true);
  });
  it("connects an adjacent older source when it arrives on the next page", () => {
    const pages = [{ entries: [reply], nextCursor: "older" }, { entries: [source], nextCursor: null }];
    expect(projectTimelineRows(projectTimelineEntries(pages, true))[1].connected).toBe(true);
  });
});
