import "reflect-metadata"
import { afterEach, beforeEach, expect, it } from "vitest"
import { PrismaService } from "@server/prisma/prisma.service"
import { RoomAccessService } from "@server/api/v1/rooms/room-access.service"
import { RoomEventsService } from "@server/api/v1/rooms/room-events.service"
import type { RoomHistoryEvent } from "../../../../types/room-events"

const prisma = new PrismaService()
const access = new RoomAccessService()
Object.assign(access, { prisma })
const service = new RoomEventsService()
Object.assign(service, { prisma, access })
let owner: number, visitor: number, parent: number, room: number
const users: number[] = [], rooms: number[] = []
const now = new Date()
const old = new Date(now.getTime() - 86400000)
async function createRoom(name: string, parentId?: number) {
  const created = await prisma.room.create({ data: { name, parent_id: parentId, owner_id: owner, porosity: "open", created_at: old, updated_at: old } })
  rooms.push(created.id)
  return created.id
}
async function allEvents(user = owner) {
  const events: RoomHistoryEvent[] = []
  let cursor: string | undefined
  do {
    const page = await service.list(room, user, cursor)
    events.push(...page.events)
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return events
}
beforeEach(async () => {
  for (const name of ["Maya", "Alex"]) {
    const user = await prisma.user.create({ data: { email: `${crypto.randomUUID()}@room-events.test`, username: name, created_at: old, updated_at: old } })
    users.push(user.id)
  }
  ;[owner, visitor] = users
  parent = await createRoom("Parent")
  room = await createRoom("Studio", parent)
  await prisma.roomMembership.createMany({ data: [
    { room_id: parent, user_id: visitor, created_at: old, updated_at: old },
    { room_id: room, user_id: owner, created_at: old, updated_at: old },
  ] })
})
afterEach(async () => {
  await prisma.reply.deleteMany({ where: { entry: { room_id: { in: rooms } } } })
  await prisma.entry.deleteMany({ where: { room_id: { in: rooms } } })
  await prisma.chatMessage.deleteMany({ where: { room_id: { in: rooms } } })
  await prisma.round.deleteMany({ where: { room_id: { in: rooms } } })
  await prisma.roomVisit.deleteMany({ where: { room_id: { in: rooms } } })
  await prisma.roomMembership.deleteMany({ where: { room_id: { in: rooms } } })
  for (const id of rooms.reverse()) await prisma.room.delete({ where: { id } })
  await prisma.user.deleteMany({ where: { id: { in: users } } })
  rooms.length = 0; users.length = 0
})

it("records real changes atomically, retains names, and omits routine edits and content activity", async () => {
  expect((await allEvents()).map(event => event.kind).sort()).toEqual(["member-joined", "room-created"])
  await prisma.room.update({ where: { id: room }, data: { name: "New Studio", porosity: "masked", owner_id: visitor } })
  await prisma.room.update({ where: { id: room }, data: { name: "New Studio", porosity: "masked", reply_mode: "simple", updated_at: now } })
  await prisma.roomMembership.updateMany({ where: { room_id: room }, data: { notify: false, username_override: "New name" } })
  await prisma.roomMembership.create({ data: { room_id: room, user_id: visitor, username_override: "Alex in Studio", created_at: now, updated_at: now } })
  await createRoom("Field recordings", room)
  const entry = await prisma.entry.create({ data: { room_id: room, user_id: owner, status: "published", created_at: now, updated_at: now } })
  await prisma.reply.create({ data: { entry_id: entry.id, user_id: owner, status: "published", created_at: now, updated_at: now } })
  await prisma.chatMessage.create({ data: { room_id: room, author_id: owner, body: "Hello", masked_alias: "", fire_at: now, expires_at: now, created_at: now, updated_at: now } })
  const events = await allEvents()
  expect(events).toHaveLength(7)
  expect(events).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "room-renamed", from: "Studio", to: "New Studio" }),
    expect.objectContaining({ kind: "access-changed", access: "masked" }),
    expect.objectContaining({ kind: "host-changed", host: "Alex" }),
    expect.objectContaining({ kind: "side-room-created", room: "Field recordings" }),
    expect.objectContaining({ kind: "member-joined", member: "Maya" }),
    expect.objectContaining({ kind: "member-joined", member: "Alex in Studio" }),
  ]))
  await expect(prisma.$transaction(async tx => {
    await tx.room.update({ where: { id: room }, data: { name: "Rolled back" } })
    throw new Error("Rollback")
  })).rejects.toThrow("Rollback")
  expect(await allEvents()).toEqual(events)
  await prisma.roomMembership.updateMany({ where: { room_id: room, user_id: visitor }, data: { disabled: true } })
  expect(await allEvents()).toEqual(events)
  await prisma.roomMembership.updateMany({ where: { room_id: room, user_id: visitor }, data: { disabled: false } })
  expect((await allEvents()).filter(event => event.kind === "member-joined")).toHaveLength(3)
})

it("captures starts, scheduled SQL completion, and cancellation exactly once with usable Round identities", async () => {
  const round = await prisma.round.create({ data: { room_id: room, host_id: owner, name: "Small gestures", created_at: old, updated_at: old } })
  expect((await allEvents()).some(event => "roundId" in event)).toBe(false)
  await prisma.round.update({ where: { id: round.id }, data: { status: "active", started_at: old } })
  await prisma.round.update({ where: { id: round.id }, data: { status: "active", name: "A new title" } })
  // Scheduled lifecycle uses SQL rather than an API mutation.
  await prisma.$executeRaw`UPDATE rounds SET status = 'archived', closed_at = ${now.toISOString()}::timestamp WHERE id = ${round.id}`
  await prisma.round.update({ where: { id: round.id }, data: { status: "archived" } })
  const cancelled = await prisma.round.create({ data: { room_id: room, host_id: owner, name: "Cancelled Round", status: "draft", created_at: old, updated_at: old } })
  await prisma.round.update({ where: { id: cancelled.id }, data: { status: "cancelled", closed_at: now } })
  const events = (await allEvents()).filter(event => "roundId" in event)
  expect(events).toEqual([
    expect.objectContaining({ kind: "round-cancelled", roundId: String(cancelled.id), round: "Cancelled Round" }),
    expect.objectContaining({ kind: "round-ended", roundId: String(round.id), round: "A new title", date: now.toISOString().replace("Z", "000Z") }),
    expect.objectContaining({ kind: "round-started", roundId: String(round.id), round: "Small gestures" }),
  ])
  await access.visit(room, visitor)
  expect((await allEvents(visitor)).filter(event => "roundId" in event)).toHaveLength(2)
  await prisma.round.update({ where: { id: round.id }, data: { room_id: parent } })
  expect((await allEvents()).filter(event => "roundId" in event)).toHaveLength(1)
})

it("pages deterministically across equal and microsecond timestamps without trusting a cursor for access", async () => {
  for (let index = 0; index < 13; index++) {
    await prisma.room.update({ where: { id: room }, data: { name: `Studio ${index}` } })
  }
  await prisma.$executeRaw`UPDATE room_events SET occurred_at = '2026-11-12 12:00:00.123456'::timestamp WHERE room_id = ${room} AND kind = 'room-renamed'`
  const first = await service.list(room, owner)
  expect(first.events).toHaveLength(5)
  expect(first.nextCursor).toBeTruthy()
  const second = await service.list(room, owner, first.nextCursor!)
  expect(second.events).toHaveLength(5)
  const all = await allEvents()
  expect(all).toHaveLength(15)
  expect(new Set(all.map(event => event.id)).size).toBe(15)
  expect(all.slice(0, 10)).toEqual([...first.events, ...second.events])
  await expect(service.list(parent, visitor, first.nextCursor!)).rejects.toThrow("Invalid Room feed cursor")
  await expect(service.list(room, owner, "garbage")).rejects.toThrow("Invalid Room feed cursor")
  await prisma.roomMembership.updateMany({ where: { room_id: room, user_id: owner }, data: { disabled: true } })
  await expect(service.list(room, owner, first.nextCursor!)).rejects.toThrow("Forbidden")
})

it("applies current Room and side-room visibility on every page", async () => {
  const child = await createRoom("Side study", room)
  await access.visit(room, visitor)
  expect((await allEvents(visitor)).some(event => event.kind === "side-room-created")).toBe(true)
  await prisma.room.update({ where: { id: child }, data: { deleted_at: now } })
  expect((await allEvents(visitor)).some(event => event.kind === "side-room-created")).toBe(false)
  await prisma.room.update({ where: { id: room }, data: { porosity: "masked" } })
  expect(await service.list(room, visitor)).toEqual({ events: [], nextCursor: null })
  expect((await allEvents()).length).toBeGreaterThan(0)
  await prisma.room.update({ where: { id: room }, data: { deleted_at: now } })
  await expect(service.list(room, owner)).rejects.toThrow("Forbidden")
})
