import { io } from "socket.io-client"
import { IoAdapter } from "@nestjs/platform-socket.io"
import { RealtimeModule } from "../../../server/realtime/realtime.module"
import { getSchema } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { entryBodyDocument } from "../../../frontend/src/lib/materialNodes"
import { assertDemoUploadQuota } from "../../../server/demo/demo-upload-quota"
import "reflect-metadata"
import { Controller, Get, Module, UseGuards } from "@nestjs/common"
import { NestFactory, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core"
import type { INestApplication } from "@nestjs/common"
import { AuthModule } from "../../../server/api/v1/auth/auth.module"
import { MediaAuthGuard } from "../../../server/api/v1/auth/media-auth.guard"
import { MEDIA_AUTH_COOKIE_NAME } from "../../../server/api/v1/auth/media-auth-cookie"
import { DemoHttpGuard, DemoHttpInterceptor } from "../../../server/demo/demo-http"
import { DemoModule } from "../../../server/demo/demo.module"
import { ApplicationPolicy } from "../../../server/runtime/application-policy"
import { DemoApplicationPolicy } from "../../../server/demo/demo-application-policy"
import { DemoController } from "../../../server/demo/demo.controller"
@Controller("api/v1/demo-test")
class DemoTestPrivateController {
  @Get("private") @UseGuards(MediaAuthGuard)
  read() { return { ok: true } }
}
@Module({ imports: [DemoModule.runtime(), AuthModule, RealtimeModule], controllers: [DemoController, DemoTestPrivateController], providers: [{ provide: APP_GUARD, useClass: DemoHttpGuard }, { provide: APP_INTERCEPTOR, useClass: DemoHttpInterceptor }] })
class DemoTestModule {}
let httpApp: INestApplication | undefined

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { PrismaService } from "../../../server/prisma/prisma.service"
import { DemoAccessService } from "../../../server/demo/demo-access.service"
import { DemoOperations } from "../../../server/demo/demo-operations.service"
import { AuthService } from "../../../server/api/v1/auth/auth.service"
import { demoMutationAllowed } from "../../../server/demo/demo-policy"
import { closeDemoLocks, demoLock } from "../../../server/demo/demo-locks"
import { assertDemoDeployment } from "../../../server/demo/demo-config"
import { demoAudioDocument, demoTrackPresentation, demoTracks, demoWall } from "../../../server/demo/demo-content"
const prisma = new PrismaService()
const access = new DemoAccessService()
Object.assign(access, { prisma })
const auth = new AuthService()
const extension = Object.assign(new DemoApplicationPolicy(), { access })
const policy = new ApplicationPolicy()
Object.assign(policy, { extension })
Object.assign(auth, { prisma, policy })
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
  await httpApp?.close(); await prisma.$disconnect(); await closeDemoLocks(); vi.unstubAllEnvs()
})
// The shared test environment validates isolation; normal app databases are never used.
const requireDedicated = () => assertDemoDeployment()
describe("demo grants and reset", () => {
  it("requires an isolated deployment and preserves exact content selections", () => {
    requireDedicated()
    expect(demoWall).toEqual(["mailboxing-v4", "leeward", "kirby-cove", "all-roads-return-v2"])
    expect(demoTracks).toHaveLength(8)
    expect(demoTracks.find(t => t.key === "mailboxing-v4")!.replies.filter(r => r.seconds !== undefined).map(r => [r.seconds, r.by, r.text])).toEqual([[3.7, "theo", "the tone gets a bit wonky here. maybe try a different sample"]])
    expect(demoTracks.find(t => t.key === "leeward")!.text).toBe("")
  })
  it("gives each person a distinct posting habit without copying filenames into entry titles", () => {
    const latest = demoWall.map(key => demoTracks.find(track => track.key === key)!)
    const [alex, maya, theo, dave] = latest.map(track => demoTrackPresentation(track, 1))
    expect(alex.formatData.title).toBeNull()
    expect(alex.roomStatement).toBe("I added some percussion to this one. I've been listening to it on repeat and I need to leave it alone for a bit.")
    expect(alex.content.content?.[0]).toEqual({ type: "paragraph", content: [] })
    expect(maya.formatData.title).toBeNull()
    expect(maya.roomStatement).toBe("")
    expect(maya.content.content?.[0]).toEqual({ type: "paragraph", content: [] })
    expect(theo.formatData.title).toBeNull()
    expect(theo.roomStatement).toContain("everything compacted")
    expect(dave.formatData.title).toBe("one more layer")
    for (const track of demoTracks) {
      expect(demoTrackPresentation(track, 1).formatData.title).not.toBe(track.file.replace(/\.[^.]+$/, ""))
    }
  })
  it("places specific feedback on the longer recording and preserves Theo's informal voice", () => {
    const leeward = demoTracks.find(track => track.key === "leeward")!
    expect(leeward.replies.filter(reply => reply.seconds !== undefined).map(reply => [reply.by, reply.seconds])).toEqual([["alex", 84], ["dave", 108], ["theo", 180]])
    for (const track of demoTracks) {
      if (track.owner === "theo") expect(track.text.endsWith(".")).toBe(false)
      for (const reply of track.replies) if (reply.by === "theo") expect(reply.text.endsWith(".")).toBe(false)
    }
  })
  it("reopens media-only seed entries through the canonical rich-body adapter", () => {
    const body = entryBodyDocument("", demoAudioDocument(1, "mailboxing"))
    expect(() => getSchema([StarterKit]).nodeFromJSON(body).check()).not.toThrow()
  })
  it("creates independent labeled sandboxes concurrently and reuses a completed label", async () => {
    const operations = new DemoOperations()
    Object.assign(operations, { prisma, provisioner: { provision: async (id: number) => { ids.push(id); return generation(id) } } })
    const label = `parallel-demo-${Date.now()}`
    const [a, b] = await Promise.all([operations.create(label + "-a"), operations.create(label + "-b")])
    expect(a).not.toBe(b)
    expect(await operations.create(label + "-a")).toBe(a)
  })
  it("reuses one link without collecting email and issues only Alex's scoped session", async () => {
    const s = await sandbox(), { secret, grant } = await access.createGrant(s.id)
    expect(grant.secret_hash).not.toContain(secret)
    const [a,b] = await Promise.all([access.exchange(secret), access.exchange(secret)])
    expect(a.session.id).not.toBe(b.session.id)
    expect(a.session.user_id).toBe(s.user.id)
    const token = auth.issueAccessToken(s.user.id, a.session)
    const identity = auth.verifyAccessToken(token)
    expect((await policy.validateSession(identity))?.scopeId).toBe(s.id)
    await expect(access.validate({ userId: s.user.id })).rejects.toThrow()
    expect(() => auth.issueAccessToken(s.user.id)).toThrow()
    await expect(auth.requestOtp(s.user.email)).rejects.toThrow("demo link")
    const refresh = await auth.issueRefreshToken(s.user.id, undefined, a.session)
    const rotated = await auth.rotateRefreshToken(refresh)
    expect(auth.verifyAccessToken(rotated.accessToken).restriction?.id).toBe(a.session.id)
    await expect(auth.rotateRefreshToken(refresh)).rejects.toThrow()
    await prisma.demoGrant.update({ where: { id: grant.id }, data: { expires_at: new Date(0) } })
    await expect(policy.validateSession(identity)).rejects.toThrow()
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
  it("allows live delivery while every HTTP admission connection is in use", async () => {
    const s = await sandbox()
    let admitted = 0, release!: () => void
    const allAdmitted = new Promise<void>(resolve => { release = resolve })
    await Promise.all(Array.from({ length: 8 }, () => demoLock(s.id, "request", async () => {
      if (++admitted === 8) release()
      await allAdmitted
      await demoLock(s.id, "delivery", async () => {})
    })))
  })
  it("keeps the current generation if replacement provisioning fails", async () => {
    const s = await sandbox()
    const operations = new DemoOperations()
    Object.assign(operations, { prisma, provisioner: { provision: async () => { throw new Error("processing failed") } } })
    await expect(operations.reset(s.id)).rejects.toThrow("processing failed")
    expect((await prisma.demoSandbox.findUniqueOrThrow({ where: { id: s.id } })).active_generation_id).toBe(s.generationId)
  })
  it("reopens links and refreshes with stale media cookies, but rejects stale private media access", async () => {
    httpApp = await NestFactory.create(DemoTestModule, { logger: false })
    httpApp.useWebSocketAdapter(new IoAdapter(httpApp))
    await httpApp.listen(0, "127.0.0.1")
    const base = await httpApp.getUrl()
    const s = await sandbox(), link = await access.createGrant(s.id)
    const old = await access.exchange(link.secret)
    const staleCookie = `${MEDIA_AUTH_COOKIE_NAME}=${auth.issueAccessToken(s.user.id, old.session)}`
    const operations = new DemoOperations()
    Object.assign(operations, { prisma, provisioner: { provision: async () => generation(s.id) } })
    await operations.reset(s.id)
    const privateRead = await fetch(base + "/api/v1/demo-test/private", { headers: { cookie: staleCookie } })
    expect(privateRead.status).toBe(401)
    const exchange = await fetch(base + "/api/v1/demo/exchange", { method: "POST", headers: { "Content-Type": "application/json", cookie: staleCookie }, body: JSON.stringify({ secret: link.secret }) })
    expect(exchange.status).toBe(201)
    const tokens = await exchange.json() as { accessToken: string; refreshToken: string }
    const refresh = await fetch(base + "/api/v1/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json", cookie: staleCookie }, body: JSON.stringify({ refreshToken: tokens.refreshToken }) })
    expect(refresh.status).toBe(201)
    const current = await fetch(base + "/api/v1/demo-test/private", { headers: { cookie: `${MEDIA_AUTH_COOKIE_NAME}=${tokens.accessToken}` } })
    expect(current.status).toBe(200)
    const forbidden = await fetch(base + "/api/v1/auth/request_otp", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens.accessToken}` }, body: JSON.stringify({ email: "person@example.com" }) })
    expect(forbidden.status).toBe(403)
  })
  it("invalidates a connected restricted socket through the generic session-ended event", async () => {
    const s = await sandbox(), link = await access.createGrant(s.id)
    const { session } = await access.exchange(link.secret)
    const socket = io(await httpApp!.getUrl(), { transports: ["websocket"], reconnection: false, forceNew: true,
      auth: { token: auth.issueAccessToken(s.user.id, session) } })
    const ended = vi.fn()
    socket.on("session_ended", ended)
    try {
      await vi.waitFor(() => expect(socket.connected).toBe(true), { timeout: 5000 })
      const operations = new DemoOperations()
      Object.assign(operations, { prisma })
      await operations.revoke(link.grant.id)
      await vi.waitFor(() => expect(ended).toHaveBeenCalledOnce(), { timeout: 5000 })
      await vi.waitFor(() => expect(socket.connected).toBe(false))
    } finally { socket.disconnect() }
  })
  it("admits ordinary demo media and rejects oversized uploads before storage", async () => {
    const s = await sandbox()
    await expect(assertDemoUploadQuota(prisma, s.user.id, 1024)).resolves.toBeUndefined()
    await expect(assertDemoUploadQuota(prisma, s.user.id, 51 * 1024 * 1024)).rejects.toThrow("upload allowance")
    await expect(assertDemoUploadQuota(prisma, -1, 1024)).rejects.toThrow("Demo account")
  })
  it("denies unrelated write capabilities while permitting entry and reply flows", () => {
    for (const path of ["/api/v1/projects/1/invitations", "/api/v1/auth/passkeys/registration/options", "/api/v1/agent-connections", "/api/v2/rooms/1/join", "/api/push_subscriptions", "/api/v1/entries/1/round"])
      expect(demoMutationAllowed("POST", path)).toBe(false)
    expect(demoMutationAllowed("POST", "/api/v1/entries/1/replies")).toBe(true)
    expect(demoMutationAllowed("POST", "/api/v1/projects/1/entries/2/share-draft")).toBe(true)
    expect(demoMutationAllowed("PATCH", "/api/v1/entries/1/replies/2")).toBe(true)
  })
})
