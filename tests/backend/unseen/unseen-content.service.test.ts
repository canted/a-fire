import { describe, expect, it, vi } from "vitest"
import { UnseenContentService } from "@server/api/v1/unseen/unseen-content.service"
import { ForbiddenException } from "@nestjs/common"
import { withTestDependencies } from "@tests/backend/helpers/service"

describe("UnseenContentService", () => {
  it.each(["draft", "published"])("rejects private project %s IDs before unread reads or writes", async (status) => {
    const service = withTestDependencies(new UnseenContentService(), {
      prisma: {
        entry: { findUnique: vi.fn().mockResolvedValue({
          id: 12, status, project_id: 8, creation_origin: "project_material", room_id: null, square_id: null, square: null,
        }) },
        reply: { findMany: vi.fn() },
        entryViewState: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
      },
    })
    await expect(service.markPostSeen(9, 12, { postVisible: true, replyIds: [3] })).rejects.toBeInstanceOf(ForbiddenException)
    expect(service.prisma.reply.findMany).not.toHaveBeenCalled()
    expect(service.prisma.entryViewState.findUnique).not.toHaveBeenCalled()
    expect(service.prisma.entryViewState.create).not.toHaveBeenCalled()
    expect(service.prisma.entryViewState.update).not.toHaveBeenCalled()
  })

  it("counts each unread reply separately and adds unseen chat messages", async () => {
    const records = [1, 2, 3, 4].map(id => ({ id, notification_event: { room_id: 7 } }))
    const prisma = { notificationInboxItem: { findMany: vi.fn().mockResolvedValue(records) } }
    const serialize = vi.fn().mockResolvedValue([
      { id: "1", contentSeen: true, notificationEvent: { eventType: "post_created" } },
      { id: "2", contentSeen: false, notificationEvent: { eventType: "chat_message_created" } },
      { id: "3", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "1" } },
      { id: "4", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "2" } },
    ])
    const service = new UnseenContentService()
    Object.assign(service, { prisma, inboxSerializer: { serialize } })
    await expect(service.countForUser(1)).resolves.toEqual({ total: 3, entries: 1, replies: 2 })
    expect(prisma.notificationInboxItem.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { user_id: 1, seen_at: null },
    }))
    expect(serialize).toHaveBeenCalledWith(records)
    const grouped = await service.countForUserWithRooms(1, [7]);
    expect(grouped.byRoom.get(7)).toEqual({ total: 3, entries: 1, replies: 2 });
    expect(grouped.byEntry.get(9)).toBe(2);
    serialize.mockResolvedValue([{ contentSeen: true, notificationEvent: { eventType: "chat_message_created" } }])
    await expect(service.countForUser(1)).resolves.toEqual({ total: 0, entries: 0, replies: 0 })
  })

  it("includes older unread notices across batches and deduplicates the same reply across them", async () => {
    const first = Array.from({ length: 250 }, (_, index) => ({ id: index + 1 }))
    const findMany = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce([{ id: 251 }])
    const reply = { contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "1" } }
    const serialize = vi.fn().mockResolvedValueOnce([reply]).mockResolvedValueOnce([
      reply, { contentSeen: false, notificationEvent: { eventType: "chat_message_created" } },
    ])
    const service = new UnseenContentService()
    Object.assign(service, { prisma: { notificationInboxItem: { findMany } }, inboxSerializer: { serialize } })
    await expect(service.countForUser(7)).resolves.toEqual({ total: 2, entries: 1, replies: 1 })
    expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { user_id: 7, seen_at: null, id: { gt: 250 } },
    }))
  })

  it("exposes only resolved unseen reply identities without changing totals or marking content read", async () => {
    const records = [1, 2, 3, 4, 5].map(id => ({ id, notification_event: { room_id: 7 } }))
    const findMany = vi.fn().mockResolvedValue(records)
    const serialize = vi.fn().mockResolvedValue([
      { id: "1", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "41" } },
      { id: "2", contentSeen: false, notificationEvent: { eventType: "reply_mentioned", entryId: "9", replyId: "41" } },
      { id: "3", contentSeen: true, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "42" } },
      { id: "4", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "10", replyId: "43" } },
      { id: "5", contentSeen: false, notificationEvent: { eventType: "chat_message_created" } },
    ])
    const updateMany = vi.fn()
    const service = withTestDependencies(new UnseenContentService(), {
      prisma: { notificationInboxItem: { findMany, updateMany } }, inboxSerializer: { serialize },
    })
    await expect(service.countWithReplyIdsForUser(8)).resolves.toEqual({
      total: 3, entries: 1, replies: 2, replyIdsByEntry: { "9": [41], "10": [43] },
    })
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { user_id: 8, seen_at: null } }))
    expect(serialize).toHaveBeenCalledWith(records)
    expect(updateMany).not.toHaveBeenCalled()
  })

  it("does not write a read position when nothing was exposed", async () => {
    const service = new UnseenContentService()
    const execute = vi.fn()
    Object.assign(service, { prisma: {
      entry: { findUnique: vi.fn().mockResolvedValue({ id: 9, room_id: 3, square: null }) },
      roomMembership: { findFirst: vi.fn().mockResolvedValue({ id: 1 }) },
      $executeRaw: execute,
    } })
    vi.spyOn(service, "countForUser").mockResolvedValue({ total: 0, entries: 0, replies: 0 })
    await service.markPostSeen(1, 9, {})
    expect(execute).not.toHaveBeenCalled()
  })

  it("marks all currently readable posts and replies as seen", async () => {
    const countForUser = vi.spyOn(UnseenContentService.prototype, "countForUser").mockResolvedValue({
      total: 0,
      entries: 0,
      replies: 0,
    })
    const prisma = {
      $executeRaw: vi.fn(async (_query: { strings: string[] }) => 3),
      notificationInboxItem: { updateMany: vi.fn().mockResolvedValue({ count: 2 }) },
    }
    const service = new UnseenContentService()
    ;(service as any).prisma = prisma

    await expect(service.markAllSeen(1)).resolves.toEqual({ total: 0, entries: 0, replies: 0 })

    expect(prisma.$executeRaw).toHaveBeenCalledTimes(1)
    const query = prisma.$executeRaw.mock.calls[0][0] as { strings: string[] }
    expect(query.strings.join(" ")).toContain("latest_reply_cursors")
    expect(query.strings.join(" ")).toContain("room_memberships")
    expect(query.strings.join(" ")).toContain("cm.room_id = p.room_id")
    expect(query.strings.join(" ")).toContain("ON CONFLICT")
    expect(query.strings.join(" ")).toContain("UPDATE notification_inbox_items")
    expect(prisma.notificationInboxItem.updateMany).not.toHaveBeenCalled()
    expect(countForUser).toHaveBeenCalledWith(1)
    countForUser.mockRestore()
  })
})

it("counts unique unseen responses to accessible work owned by the viewer", async () => {
  const prisma = { entry: { findMany: vi.fn().mockResolvedValue([{ id: 9 }]) }, notificationInboxItem: { findMany: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]) } };
  const reply = { contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "2" } };
  const serialize = vi.fn().mockResolvedValue([reply, reply, { ...reply, contentSeen: true, notificationEvent: { ...reply.notificationEvent, replyId: "3" } }]);
  const service = new UnseenContentService();
  Object.assign(service, { prisma, inboxSerializer: { serialize } });
  await expect(service.countResponsesToOwnPosts(8, [4])).resolves.toBe(1);
  expect(prisma.entry.findMany).not.toHaveBeenCalled();
  expect(prisma.notificationInboxItem.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { user_id: 8, seen_at: null, notification_event: { room_id: { in: [4] }, entry: { user_id: 8, status: "published", room_id: { in: [4] } } } } }));
});

it("computes overall and requested Room counts from one authorized scan", async () => {
  const records = [
    { id: 1, notification_event: { room_id: 4 } },
    { id: 2, notification_event: { room_id: 4 } },
    { id: 3, notification_event: { room_id: 5 } },
    { id: 4, notification_event: { room_id: 6 } },
    { id: 5, notification_event: { room_id: 4 } },
    { id: 6, notification_event: { room_id: 4 } },
  ];
  const findMany = vi.fn().mockResolvedValue(records);
  const reply = { contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "2" } };
  const serialize = vi.fn().mockResolvedValue([
    { ...reply, id: "1" }, { ...reply, id: "2" },
    { id: "3", contentSeen: false, notificationEvent: { eventType: "post_created" } },
    { id: "4", contentSeen: false, notificationEvent: { eventType: "post_created" } },
    { ...reply, id: "5", contentSeen: true },
    // Item 6 is withheld by canonical authorization.
  ]);
  const service = new UnseenContentService();
  Object.assign(service, { prisma: { notificationInboxItem: { findMany } }, inboxSerializer: { serialize } });
  const result = await service.countForUserWithRooms(8, [4, 5, 7]);
  expect(result.overall).toEqual({ total: 3, entries: 2, replies: 1 });
  expect(result.byRoom.get(4)).toEqual({ total: 1, entries: 0, replies: 1 });
  expect(result.byRoom.get(5)).toEqual({ total: 1, entries: 1, replies: 0 });
  expect(result.byRoom.get(7)).toEqual({ total: 0, entries: 0, replies: 0 });
  expect(result.byRoom.has(6)).toBe(false);
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(serialize).toHaveBeenCalledTimes(1);
});

it("maps unseen Wall updates to their entry and clears them from resolved read state", async () => {
  const serialize = vi.fn().mockResolvedValue([
    { id: "1", contentSeen: false, notificationEvent: { eventType: "post_created", entryId: "9" } },
    { id: "2", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "11" } },
    { id: "3", contentSeen: false, notificationEvent: { eventType: "reply_created", entryId: "9", replyId: "12" } },
    { id: "4", contentSeen: false, notificationEvent: { eventType: "chat_message_created", entryId: "10" } },
    { id: "5", contentSeen: true, notificationEvent: { eventType: "post_created", entryId: "11" } },
  ]);
  const findMany = vi.fn().mockResolvedValue([{ id: 1 }]);
  const service = new UnseenContentService();
  Object.assign(service, { prisma: { notificationInboxItem: { findMany } }, inboxSerializer: { serialize } });
  expect(await service.countRoomEntries(1, 4)).toEqual(new Map([[9, 3]]));
  expect(await service.countRoomActivity(1, 4)).toEqual({ entries: new Map([[9, 3]]), posts: new Map([[9, 1]]) });
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { user_id: 1, seen_at: null, notification_event: { room_id: 4 } } }));
  serialize.mockResolvedValue([{ id: "1", contentSeen: true, notificationEvent: { eventType: "post_created", entryId: "9" } }]);
  expect(await service.countRoomEntries(1, 4)).toEqual(new Map());
});


it("resolves unseen entry owners within the authorized Room and published scope", async () => {
  const findMany = vi.fn().mockResolvedValue([{ id: 39, user_id: 7 }, { id: 38, user_id: null }]);
  const service = new UnseenContentService();
  Object.assign(service, { prisma: { entry: { findMany } } });
  expect(await service.roomEntryAuthors(4, [39, 38])).toEqual({ "39": "7" });
  expect(findMany).toHaveBeenCalledWith({ where: { id: { in: [39, 38] }, room_id: 4, status: "published" }, select: { id: true, user_id: true } });
  findMany.mockClear();
  expect(await service.roomEntryAuthors(4, [])).toEqual({});
  expect(findMany).not.toHaveBeenCalled();
});
