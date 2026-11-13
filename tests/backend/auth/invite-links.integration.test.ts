import "reflect-metadata";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaService } from "@server/prisma/prisma.service";
import { AuthService } from "@server/api/v1/auth/auth.service";
import { InvitesService } from "@server/api/v1/invites/invites.service";
import { withTestDependencies } from "@tests/backend/helpers/service";
const prisma = new PrismaService();
const mailer = { sendOtpEmail: vi.fn() };
const boss = { enqueueInTransaction: vi.fn() };
const auth = withTestDependencies(new AuthService(), { prisma, mailer });
const invites = withTestDependencies(new InvitesService(), { prisma, boss });
let roomId: number;
const userIds: number[] = [];
const emails: string[] = [];
async function user() {
  const email = `${crypto.randomUUID()}@link.test`;
  emails.push(email);
  const row = await prisma.user.create({ data: { email, username: email.split('@')[0], created_at: new Date(), updated_at: new Date() } });
  userIds.push(row.id);
  return row;
}
async function link() {
  const result = await invites.createLink(userIds[0], roomId);
  expect(result.link_path).toMatch(/^\/auth\/invite\/[A-Za-z0-9_-]{43}$/);
  return prisma.invite.findUniqueOrThrow({ where: { id: result.id } });
}
beforeAll(async () => {
  const owner = await user();
  const room = await prisma.room.create({ data: { owner_id: owner.id, name: 'Link room', porosity: 'closed', created_at: new Date(), updated_at: new Date() } });
  roomId = room.id;
  await prisma.roomMembership.create({ data: { room_id: roomId, user_id: owner.id, created_at: new Date(), updated_at: new Date() } });
});
afterAll(async () => {
  await prisma.oneTimeToken.deleteMany({ where: { email: { in: emails } } });
  await prisma.invite.deleteMany({ where: { room_id: roomId } });
  await prisma.roomMembership.deleteMany({ where: { room_id: roomId } });
  await prisma.room.delete({ where: { id: roomId } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});
it('previews without consuming; requires authentication; concurrent claim admits exactly one user', async () => {
  const invitation = await link();
  expect(boss.enqueueInTransaction).not.toHaveBeenCalled();
  expect(await auth.previewInvite(invitation.token)).toMatchObject({ room: { name: 'Link room' }, single_use_link: true, status: 'active' });
  await expect(auth.acceptInvite(invitation.token)).rejects.toThrow('Sign in');
  const a = await user(), b = await user();
  const results = await Promise.allSettled([auth.acceptInvite(invitation.token, a.id), auth.acceptInvite(invitation.token, b.id)]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(await prisma.roomMembership.count({ where: { room_id: roomId, user_id: { in: [a.id, b.id] } } })).toBe(1);
  const claimed = await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } });
  expect(claimed.used_at).not.toBeNull();
  expect([a.id, b.id]).toContain(claimed.claimed_by_user_id);
  expect(await auth.acceptInvite(invitation.token, claimed.claimed_by_user_id)).toMatchObject({ redirect: `/app/rooms/${roomId}` });
});
it('verifies a new email without reserving the link; existing members do not consume it', async () => {
  const invitation = await link();
  const email = `${crypto.randomUUID()}@link.test`;
  emails.push(email);
  await auth.requestOtp(email, invitation.token);
  const code = await prisma.oneTimeToken.findFirstOrThrow({ where: { email } });
  expect(mailer.sendOtpEmail).toHaveBeenCalledWith(email, code.token);
  const result = await auth.verifyOtp(email, code.token);
  userIds.push(result.userId);
  expect((await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } })).used_at).toBeNull();
  await expect(auth.verifyOtp(email, code.token)).rejects.toThrow();
  await auth.acceptInvite(invitation.token, userIds[0]);
  expect((await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } })).used_at).toBeNull();
  await auth.acceptInvite(invitation.token, result.userId);
  expect(await prisma.roomMembership.findFirst({ where: { room_id: roomId, user_id: result.userId, disabled: false } })).not.toBeNull();
});
it('blocks revoked links, invalid signup links, removed members, and unauthorized link creation', async () => {
  const invitation = await link();
  const outsider = await user();
  await expect(invites.createLink(outsider.id, roomId)).rejects.toThrow('Forbidden');
  await prisma.roomMembership.create({ data: { room_id: roomId, user_id: outsider.id, disabled: true, revoked_at: new Date(), created_at: new Date(), updated_at: new Date() } });
  await expect(auth.acceptInvite(invitation.token, outsider.id)).rejects.toThrow('removed');
  expect((await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } })).used_at).toBeNull();
  const email = `${crypto.randomUUID()}@link.test`;
  emails.push(email);
  await auth.requestOtp(email, invitation.token);
  const code = await prisma.oneTimeToken.findFirstOrThrow({ where: { email } });
  await invites.expireInvite(userIds[0], invitation.id);
  await expect(auth.verifyOtp(email, code.token)).rejects.toThrow('invitation');
  await expect(auth.acceptInvite(invitation.token, outsider.id)).rejects.toThrow('expired');
  expect((await invites.listInvites(userIds[0], { roomId })).invites.find(i => i.id === invitation.id)?.link_path).toBeNull();
  const unknown = `${crypto.randomUUID()}@link.test`;
  emails.push(unknown);
  await auth.requestOtp(unknown, 'invalid');
  expect(await prisma.oneTimeToken.count({ where: { email: unknown } })).toBe(0);
});
