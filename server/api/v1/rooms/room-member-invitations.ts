import type { Prisma } from "@prisma/client"
import type { BossService } from "../../../queue/boss.service"

/** Caller holds the Room lock. User identity and notification publication are atomic. */
export async function prepareMemberInvitation(
  transaction: Prisma.TransactionClient,
  boss: BossService,
  roomId: number,
  userId: number,
  inviterId: number,
  now = new Date(),
) {
  const existing = await transaction.roomMemberInvitation.findUnique({
    where: { room_id_user_id: { room_id: roomId, user_id: userId } },
    include: { user: true, invited_by: true },
  })
  if (existing?.status === "pending") return existing
  const invitation = existing
    ? await transaction.roomMemberInvitation.update({
        where: { id: existing.id },
        data: {
          invited_by_id: inviterId,
          status: "pending",
          responded_at: null,
          updated_at: now,
        },
        include: { user: true, invited_by: true },
      })
    : await transaction.roomMemberInvitation.create({
        data: {
          room_id: roomId,
          user_id: userId,
          invited_by_id: inviterId,
          status: "pending",
          created_at: now,
          updated_at: now,
        },
        include: { user: true, invited_by: true },
      })
  const event = await transaction.notificationEvent.create({
    data: {
      event_type: "circle_member_invited",
      actor_id: inviterId,
      room_id: roomId,
      target_user_id: userId,
      payload: { invitation_id: invitation.id },
      target_path: "/app/rooms/all?invitations=1",
      created_at: now,
      updated_at: now,
    },
  })
  await boss.enqueueInTransaction(transaction, "notifications.fanout", {
    eventId: event.id,
  })
  return invitation
}
