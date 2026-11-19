import "reflect-metadata"
import { expect, it, vi } from "vitest"
import { PrismaService } from "@server/prisma/prisma.service"
import { InvitesService } from "@server/api/v1/invites/invites.service"
import { AuthService } from "@server/api/v1/auth/auth.service"
import { RoomAccessService } from "@server/api/v1/rooms/room-access.service"
import { canReadContentNotice } from "@server/notifications/notification-access"
import { withTestDependencies } from "@tests/backend/helpers/service"

it("keeps invitations discoverable without push, binds selected users, and authorizes recipient decisions", async () => {
  const prisma = new PrismaService()
  const now = new Date()
  const users = await Promise.all(
    ["Owner", "Recipient", "Other"].map((username) =>
      prisma.user.create({
        data: {
          email: `${crypto.randomUUID()}@invitation.test`,
          username,
          created_at: now,
          updated_at: now,
        },
      }),
    ),
  )
  const [owner, recipient, other] = users
  const room = await prisma.room.create({
    data: {
      owner_id: owner.id,
      name: "Invitation Room",
      porosity: "closed",
      created_at: now,
      updated_at: now,
    },
  })
  const shared = await prisma.room.create({
    data: {
      owner_id: owner.id,
      name: "Shared Room",
      created_at: now,
      updated_at: now,
    },
  })
  const boss = { enqueueInTransaction: vi.fn().mockResolvedValue("job") }
  const auth = withTestDependencies(new AuthService(), { prisma, mailer: {} })
  const service = withTestDependencies(new InvitesService(), {
    prisma,
    boss,
    auth,
  })
  try {
    await prisma.roomMembership.createMany({
      data: [
        {
          room_id: room.id,
          user_id: owner.id,
          created_at: now,
          updated_at: now,
        },
        {
          room_id: shared.id,
          user_id: owner.id,
          created_at: now,
          updated_at: now,
        },
      ],
    })
    const membership = await prisma.roomMembership.create({
      data: {
        room_id: shared.id,
        user_id: recipient.id,
        created_at: now,
        updated_at: now,
      },
    })
    await expect(
      service.createInvite(owner.id, { room_id: room.id, email: "Recipient" }),
    ).rejects.toThrow("valid email")
    boss.enqueueInTransaction.mockRejectedValueOnce(
      new Error("Queue unavailable"),
    )
    await expect(
      service.createInvite(owner.id, {
        room_id: room.id,
        email: recipient.email,
      }),
    ).rejects.toThrow("Queue unavailable")
    expect(
      await prisma.roomMemberInvitation.count({ where: { room_id: room.id } }),
    ).toBe(0)
    expect(
      await prisma.notificationEvent.count({ where: { room_id: room.id } }),
    ).toBe(0)
    const sent = await service.createInvite(owner.id, {
      room_id: room.id,
      invitee_membership_id: membership.id,
    })
    expect(sent.email).toBeNull()
    expect(sent.recipient_label).toBe("Recipient")
    const pending = await service.incoming(recipient.id)
    expect(pending.invitations).toHaveLength(1)
    expect(pending.invitations[0]).toMatchObject({
      kind: "member",
      roomName: "Invitation Room",
    })
    expect(JSON.stringify(pending)).not.toContain(recipient.email)
    expect(await service.incoming(other.id)).toEqual({ invitations: [] })
    const event = await prisma.notificationEvent.findFirstOrThrow({
      where: { room_id: room.id },
    })
    expect(event).toMatchObject({
      event_type: "circle_member_invited",
      target_user_id: recipient.id,
    })
    const access = new RoomAccessService()
    withTestDependencies(access, { prisma })
    expect(
      await canReadContentNotice(access, prisma, recipient.id, event),
    ).toBe(true)
    expect(await canReadContentNotice(access, prisma, other.id, event)).toBe(
      false,
    )
    expect(boss.enqueueInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      "notifications.fanout",
      { eventId: event.id },
    )
    await service.createInvite(owner.id, {
      room_id: room.id,
      email: recipient.email,
    })
    expect(
      await prisma.notificationEvent.count({ where: { room_id: room.id } }),
    ).toBe(1)
    const invitation = pending.invitations[0]
    await expect(
      service.respond(other.id, "member", Number(invitation.id), "accept"),
    ).rejects.toThrow("not found")
    await service.respond(
      recipient.id,
      "member",
      Number(invitation.id),
      "decline",
    )
    expect((await service.incoming(recipient.id)).invitations).toEqual([])
    const link = await prisma.invite.findUniqueOrThrow({
      where: { id: sent.id },
    })
    await expect(auth.acceptInvite(link.token, recipient.id)).rejects.toThrow()
    await service.createInvite(owner.id, {
      room_id: room.id,
      email: recipient.email,
    })
    await Promise.all([
      service.respond(recipient.id, "member", Number(invitation.id), "accept"),
      service.respond(recipient.id, "member", Number(invitation.id), "accept"),
    ])
    expect(
      await prisma.roomMembership.count({
        where: { room_id: room.id, user_id: recipient.id, disabled: false },
      }),
    ).toBe(1)
    expect((await service.incoming(recipient.id)).invitations).toEqual([])
    // Historical email-only invitations remain discoverable and use canonical token acceptance.
    const legacy = await prisma.invite.create({
      data: {
        room_id: shared.id,
        email: other.email,
        invited_by_id: owner.id,
        invite_type: 0,
        token: crypto.randomUUID(),
        expires_at: new Date(Date.now() + 86400000),
        created_at: now,
        updated_at: now,
      },
    })
    expect((await service.incoming(other.id)).invitations[0]).toMatchObject({
      kind: "email",
      id: String(legacy.id),
    })
    await service.respond(other.id, "email", legacy.id, "accept")
    expect((await service.incoming(other.id)).invitations).toEqual([])
    const revoked = await service.createInvite(owner.id, {
      room_id: room.id,
      email: other.email,
    })
    await service.expireInvite(owner.id, revoked.id)
    expect((await service.incoming(other.id)).invitations).toEqual([])
  } finally {
    const ids = [room.id, shared.id]
    await prisma.notificationEvent.deleteMany({
      where: { room_id: { in: ids } },
    })
    await prisma.invite.deleteMany({ where: { room_id: { in: ids } } })
    await prisma.roomMemberInvitation.deleteMany({
      where: { room_id: { in: ids } },
    })
    await prisma.roomMembership.deleteMany({ where: { room_id: { in: ids } } })
    await prisma.room.deleteMany({ where: { id: { in: ids } } })
    await prisma.user.deleteMany({
      where: { id: { in: users.map((user) => user.id) } },
    })
    await prisma.$disconnect()
  }
})
