import "reflect-metadata"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { PrismaService } from "../../../server/prisma/prisma.service"
import { DemoAccessService } from "../../../server/demo/demo-access.service"
import { DemoOperations } from "../../../server/demo/demo-operations.service"
import { AuthService } from "../../../server/api/v1/auth/auth.service"
import { demoMutationAllowed } from "../../../server/demo/demo-policy"
import { closeDemoLocks, demoLock } from "../../../server/demo/demo-locks"
import { assertDemoDeployment } from "../../../server/demo/demo-config"
import { demoTracks, demoWall } from "../../../server/demo/demo-content"
const prisma = new PrismaService()
const access = new DemoAccessService()
Object.assign(access, { prisma })
const auth = new AuthService()
Object.assign(auth, { prisma, demoAccess: access })
const ids: number[] = []
async function generation(sandboxId: number) {
  const g = await prisma.demoGeneration.create({ data: { sandbox_id: sandboxId, status: "ready", template_version: "test" } })
  const now = new Date()
  const user = await prisma.user.create({ data: { email: `demo.${g.id}.test@example.invalid`, username: "Alex", created_at: now, updated_at: now, demo_generation_id: g.id } })
  await prisma.demoGeneration.update({ where: { id: g.id }, data: { manifest: { alexId: user.id, roomId: 123 } } })
  return { generationId: g.id, user }
}
async function sandbox() {
  const s = await prisma.demoSandbox.create({ data: { label: `demo-access-test-${Date.now()}` } }); ids.push(s.id)
  const g = await generation(s.id)
  await prisma.demoSandbox.update({ where: { id: s.id }, data: { active_generation_id: g.generationId } })
  return { id: s.id, ...g }
}
beforeAll(() => {
  vi.stubEnv("DEMO_MODE", "isolated")
  vi.stubEnv("JWT_SECRET", "demo-test-secret-with-at-least-thirty-two-characters")
})
afterAll(async () => {
  const generations = await prisma.demoGeneration.findMany({ where: { sandbox_id: { in: ids } }, select: { id: true } })
  const generationIds = generations.map(g => g.id)
  const sessions = await prisma.demoSession.findMany({ where: { generation_id: { in: generationIds } }, select: { id: true } })
  await prisma.oneTimeToken.deleteMany({ where: { demo_session_id: { in: sessions.map(s => s.id) } } })
  await prisma.demoSession.deleteMany({ where: { generation_id: { in: generationIds } } })
  await prisma.demoGrant.deleteMany({ where: { sandbox_id: { in: ids } } })
  await prisma.user.deleteMany({ where: { demo_generation_id: { in: generationIds } } })
  await prisma.demoGeneration.deleteMany({ where: { id: { in: generationIds } } })
  await prisma.demoSandbox.deleteMany({ where: { id: { in: ids } } })
  await prisma.$disconnect(); await closeDemoLocks(); vi.unstubAllEnvs()
})
// The shared test environment validates isolation; normal app databases are never used.
const requireDedicated = () => assertDemoDeployment()
describe("demo grants and reset", () => {
  it("requires an isolated deployment and preserves exact content selections", () => {
    requireDedicated()
    expect(demoWall).toEqual(["mailboxing-v4", "leeward", "kirby-cove", "all-roads-return-v2"])
    expect(demoTracks).toHaveLength(8)
    expect(demoTracks.find(t => t.key === "mailboxing-v4")!.replies.filter(r => r.seconds !== undefined).map(r => r.text)).toEqual(["nice", "really driving", "a bit stadium rock here"])
    expect(demoTracks.find(t => t.key === "leeward")!.text).toBe("")
  })
  it("reuses one link without collecting email and issues only Alex's scoped session", async () => {
    const s = await sandbox(), { secret, grant } = await access.createGrant(s.id)
    expect(grant.secret_hash).not.toContain(secret)
    const [a,b] = await Promise.all([access.exchange(secret), access.exchange(secret)])
    expect(a.session.id).not.toBe(b.session.id)
    expect(a.session.user_id).toBe(s.user.id)
    const token = auth.issueAccessToken(s.user.id, a.session)
    const identity = auth.verifyAccessToken(token)
    expect((await access.validate(identity))?.grant.id).toBe(grant.id)
    await expect(access.validate({ userId: s.user.id })).rejects.toThrow()
    expect(() => auth.issueAccessToken(s.user.id)).toThrow()
    await expect(auth.requestOtp(s.user.email)).rejects.toThrow("demo link")
    const refresh = await auth.issueRefreshToken(s.user.id, undefined, a.session)
    const rotated = await auth.rotateRefreshToken(refresh)
    expect(auth.verifyAccessToken(rotated.accessToken).demoSessionId).toBe(a.session.id)
    await expect(auth.rotateRefreshToken(refresh)).rejects.toThrow()
    await prisma.demoGrant.update({ where: { id: grant.id }, data: { expires_at: new Date(0) } })
    await expect(access.validate(identity)).rejects.toThrow()
    await expect(auth.rotateRefreshToken(rotated.refreshToken)).rejects.toThrow()
  })
  it("isolates recipient identities and rejects cross-session claims", async () => {
    const a = await sandbox(), b = await sandbox()
    const linkA = await access.createGrant(a.id), linkB = await access.createGrant(b.id)
    const sessionA = await access.exchange(linkA.secret), sessionB = await access.exchange(linkB.secret)
    expect(sessionA.session.generation_id).not.toBe(sessionB.session.generation_id)
    await expect(access.validate({ userId: b.user.id, demoSessionId: sessionA.session.id })).rejects.toThrow()
    await expect(access.exchange("garbage")).rejects.toThrow()
  })
  it("swaps generations, drains admitted writes, preserves link expiry, and revokes stale sessions", async () => {
    const s = await sandbox(), link = await access.createGrant(s.id)
    const before = await access.exchange(link.secret)
    const operations = new DemoOperations()
    Object.assign(operations, { prisma, provisioner: { provision: async () => generation(s.id) } })
    let finish!: () => void, admitted!: () => void
    const started = new Promise<void>(r => { admitted = r })
    const hold = new Promise<void>(r => { finish = r })
    const request = demoLock(s.id, "request", async () => { admitted(); await hold })
    await started
    let resetDone = false
    const reset = operations.reset(s.id).then(() => { resetDone = true })
    await new Promise(r => setTimeout(r, 50))
    expect(resetDone).toBe(false)
    finish(); await request; await reset
    await expect(access.validate({ userId: s.user.id, demoSessionId: before.session.id })).rejects.toThrow()
    const after = await access.exchange(link.secret)
    expect(after.session.generation_id).not.toBe(before.session.generation_id)
    expect(after.session.expires_at).toEqual(link.grant.expires_at)
    await operations.revoke(link.grant.id)
    await expect(access.exchange(link.secret)).rejects.toThrow()
    await expect(access.validate({ userId: after.session.user_id, demoSessionId: after.session.id })).rejects.toThrow()
    await operations.reset(s.id)
    await expect(access.exchange(link.secret)).rejects.toThrow()
  })
  it("keeps the current generation if replacement provisioning fails", async () => {
    const s = await sandbox()
    const operations = new DemoOperations()
    Object.assign(operations, { prisma, provisioner: { provision: async () => { throw new Error("processing failed") } } })
    await expect(operations.reset(s.id)).rejects.toThrow("processing failed")
    expect((await prisma.demoSandbox.findUniqueOrThrow({ where: { id: s.id } })).active_generation_id).toBe(s.generationId)
  })
  it("denies unrelated write capabilities while permitting entry and reply flows", () => {
    for (const path of ["/api/v1/projects/1/invitations", "/api/v1/auth/passkeys/registration/options", "/api/v1/agent-connections", "/api/v2/rooms/1/join", "/api/push_subscriptions", "/api/v1/entries/1/round"])
      expect(demoMutationAllowed("POST", path)).toBe(false)
    expect(demoMutationAllowed("POST", "/api/v1/entries/1/replies")).toBe(true)
    expect(demoMutationAllowed("POST", "/api/v1/projects/1/entries/2/share-draft")).toBe(true)
    expect(demoMutationAllowed("PATCH", "/api/v1/entries/1/replies/2")).toBe(true)
  })
})
