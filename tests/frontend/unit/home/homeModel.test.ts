import { contributionCalendar, homeActivityPriorities, homeFeaturedTask, homeRoomTasks, homeRoomHighlights } from "../../../../frontend/src/lib/homeModel";
import type { HomeSnapshot } from "../../../../frontend/src/lib/homeModel";
import type { RoundDetail } from "../../../../frontend/src/lib/api/rounds";

const item = (id: string, joined: boolean, submitted = false): HomeSnapshot["rounds"][number] => ({ roomName: id, detail: { round: { id, status: "active" }, phase: "submission", viewerState: { role: joined ? "participant" : null, status: joined ? "active" : null, canSubmit: joined, submittedEntryId: submitted ? "10" : null, canJoin: !joined }, submissions: [] } as unknown as RoundDetail });
describe("home round priorities", () => {
  it("orders rounds by activity instead of joined or actionable status", () => {
    const discovery = { ...item("discovery", false), activityAt: "2026-11-10T12:00:00Z" };
    const task = { ...item("task", true), activityAt: "2026-11-09T12:00:00Z" };
    const priorities = homeActivityPriorities([task, discovery, item("submitted", true, true)]);
    expect(priorities[0].detail.round.id).toBe("discovery");
  });
  it("does not present inactive rounds as current tasks", () => {
    const archived = item("archived", true); archived.detail.round.status = "archived";
    expect(homeActivityPriorities([archived])).toEqual([]);
  });
});
describe("project contribution calendar", () => {
  it("orders each week top to bottom with the latest week on the right", () => {
    const days = contributionCalendar("2026-10-05", [{ date: "2026-10-04", count: 2 }, { date: "2026-10-05", count: 1 }], 2);
    expect(days).toHaveLength(14);
    expect(days[0]).toEqual({ date: "2026-09-28", count: 0, future: false });
    expect(days[6]).toEqual({ date: "2026-10-04", count: 2, future: false });
    expect(days[7]).toEqual({ date: "2026-10-05", count: 1, future: false });
    expect(days[8].future).toBe(true);
  });
  it("uses calendar arithmetic across month and year boundaries", () => {
    const days = contributionCalendar("2027-01-01", [], 2);
    expect(days[0].date).toBe("2026-12-21");
    expect(days[11].date).toBe("2027-01-01");
    expect(days[12].future).toBe(true);
  });
});


describe("shared compact Home task", () => {
  it("ignores the old featured boost and retains stable order without timestamps", () => {
    const archived = item("archived", true);
    archived.detail.round.status = "archived";
    const data = { rounds: [item("discovery", false), item("task", true), item("featured", true), archived], recentRooms: [], featuredRoundId: "featured" };
    expect(homeRoomTasks(data).map(task => task.href)).toEqual(["/app/rounds/discovery", "/app/rounds/task", "/app/rounds/featured"]);
    expect(homeFeaturedTask(data)).toEqual(homeRoomTasks(data)[0]);
  });
  it("keeps the selected current task prompt and destination instead of substituting a recent Room", () => {
    const task = { ...item("12", true), activityAt: "2026-11-10" };
    task.currentTask = { prompt: "Read work and give feedback." };
    const discovery = item("13", false);
    const data = { rounds: [discovery, task], recentRooms: [], featuredRoundId: "12" };
    expect(homeFeaturedTask(data)).toMatchObject({ text: "Read work and give feedback.", href: "/app/rounds/12", canJoin: false });
    expect(homeFeaturedTask({ ...data, rounds: [] })).toBeUndefined();
  });
});

describe("Home Room highlight recency", () => {
  it("places newer peer feedback ahead of an older actionable Round", () => {
    const data = { rounds: [{ ...item("1", true), activityAt: "2026-11-05" }], recentRooms: [], recentFeedback: { replyId: 9, entryId: 4, roomName: "Other", preview: "Peer reply", activityAt: "2026-11-10" } };
    expect(homeRoomHighlights(data).map(tile => tile.kind)).toEqual(["feedback", "round"]);
  });
  it("includes newer Room activity even when that Room has no active Round", () => {
    const data = { rounds: [{ ...item("1", true), activityAt: "2026-11-05" }], recentRooms: [{ id: "8", name: "Active Room", unseenCount: 2, activityAt: "2026-11-10" }] };
    expect(homeRoomHighlights(data)[0]).toMatchObject({ kind: "room", room: { id: "8" } });
  });
  it("keeps a newer Round ahead of older feedback without a type preference", () => {
    const data = { rounds: [{ ...item("1", false), activityAt: "2026-11-10" }], recentRooms: [], recentFeedback: { replyId: 9, entryId: 4, roomName: "Other", preview: "Peer reply", activityAt: "2026-11-05" } };
    expect(homeRoomHighlights(data)[0].kind).toBe("round");
  });
});

it("does not attribute newer Room activity to an old Round in that Room", () => {
  const data = { rounds: [{ ...item("1", true), activityAt: "2026-11-05" }], recentRooms: [{ id: "8", name: "1", unseenCount: 2, activityAt: "2026-11-10" }] };
  expect(homeRoomHighlights(data)[0]).toMatchObject({ kind: "room", room: { id: "8" } });
});

it("aggregates pending invitations into one recency-ranked tile", () => {
  const data = { rounds: [], recentRooms: [{ id: "8", name: "Room", unseenCount: 0, activityAt: "2026-11-10" }] };
  expect(homeRoomHighlights(data, { count: 2, activityAt: "2026-11-11" })[0]).toMatchObject({ kind: "invitations", count: 2 });
  expect(homeRoomHighlights(data, { count: 0 })).toHaveLength(1);
});
it("lets older invitations leave the mosaic without displacing current Room activity", () => {
  const rounds = Array.from({ length: 5 }, (_, i) => ({ ...item(String(i), true), activityAt: "2026-11-10" }));
  expect(homeRoomHighlights({ rounds, recentRooms: [] }, { count: 2, activityAt: "2026-11-01" }).some(tile => tile.kind === "invitations")).toBe(false);
});
