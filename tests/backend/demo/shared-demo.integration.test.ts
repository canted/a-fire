import { createHmac } from "node:crypto"
import "reflect-metadata"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { Controller, Get, Post, Module, UseGuards } from "@nestjs/common"
import { APP_GUARD, APP_INTERCEPTOR, NestFactory } from "@nestjs/core"
import type { INestApplication } from "@nestjs/common"
import { PrismaService } from "@server/prisma/prisma.service"
import { AuthModule } from "@server/api/v1/auth/auth.module"
import { AuthGuard } from "@server/api/v1/auth/auth.guard"
import { AuthService } from "@server/api/v1/auth/auth.service"
import { DemoModule } from "@server/demo/demo.module"
import { DemoController } from "@server/demo/demo.controller"
import { DemoAccessService } from "@server/demo/demo-access.service"
import { DemoScopeService } from "@server/demo/demo-scope.service"
import { DemoHttpGuard, DemoHttpInterceptor } from "@server/demo/demo-http"
import { ApplicationPolicy } from "@server/runtime/application-policy"
import { runtimePolicy, withRuntimeContext } from "@server/runtime/runtime-policy"
import { closeDemoLocks } from "@server/demo/demo-locks"

@Controller("api/v1") @UseGuards(AuthGuard)
class ProtectedResources {
  @Get("rooms/:id") room() { return { ok: true } }
  @Get("rooms/:id/future-capability") future() { return { ok: true } }
  @Get("users/search") search() { return { ok: true } }
  @Post("projects") create() { return { ok: true } }
  @Post("rooms/:id/member-invitations") invite() { return { ok: true } }
}
@Module({ imports: [DemoModule.runtime(), AuthModule], controllers: [DemoController, ProtectedResources], providers: [
  { provide: APP_GUARD, useClass: DemoHttpGuard }, { provide: APP_INTERCEPTOR, useClass: DemoHttpInterceptor },
] })
class SharedApp {}

const prisma = new PrismaService()
let app: INestApplication, base: string, ordinaryId: number, realRoom: number
const sandboxes: number[] = [], generations: number[] = [], users: number[] = [], rooms: number[] = []
let demo: { token: string; secret: string; room: number; generation: number; user: number; session: string }
let second: typeof demo
async function makeDemo() {
  const sandbox = await prisma.demoSandbox.create({ data: { label: `shared-test-${Date.now()}-${sandboxes.length}` } }); sandboxes.push(sandbox.id)
  const generation = await prisma.demoGeneration.create({ data: { sandbox_id: sandbox.id, status: "ready", template_version: "shared-test" } }); generations.push(generation.id)
  const now = new Date()
  const user = await prisma.user.create({ data: { email: `shared.${generation.id}@example.invalid`, username: "Sample", demo_generation_id: generation.id, created_at: now, updated_at: now } }); users.push(user.id)
  const room = await prisma.room.create({ data: { name: "Demo", owner_id: user.id, porosity: "closed", created_at: now, updated_at: now } }); rooms.push(room.id)
  await prisma.demoGeneration.update({ where: { id: generation.id }, data: { manifest: { alexId: user.id, roomId: room.id } } })
  await prisma.demoSandbox.update({ where: { id: sandbox.id }, data: { active_generation_id: generation.id } })
  const access = app.get(DemoAccessService), grant = await access.createGrant(sandbox.id)
  const session = await access.exchange(grant.secret)
  return { token: app.get(AuthService).issueAccessToken(user.id, session.session), secret: grant.secret, room: room.id, generation: generation.id, user: user.id, session: session.session.id }
}
beforeAll(async () => {
  vi.stubEnv("DEMO_SIGNING_SECRET", "independent-shared-demo-signing-key-at-least-32-characters");
  vi.stubEnv("DEMO_MODE", "shared"); vi.stubEnv("DEMO_PUBLIC_ORIGIN", "http://127.0.0.1:4302")
  vi.stubEnv("JWT_SECRET", "shared-test-signing-secret-over-thirty-two-characters")
  app = await NestFactory.create(SharedApp, { logger: false }); await app.listen(0, "127.0.0.1"); base = await app.getUrl()
  const now = new Date()
  const user = await prisma.user.create({ data: { email: `ordinary.shared.${Date.now()}@example.test`, username: "Ordinary", created_at: now, updated_at: now } }); ordinaryId = user.id; users.push(user.id)
  const room = await prisma.room.create({ data: { name: "Real", owner_id: ordinaryId, porosity: "closed", created_at: now, updated_at: now } }); realRoom = room.id; rooms.push(room.id)
  demo = await makeDemo(); second = await makeDemo()
})
afterAll(async () => {
  await app?.close(); await closeDemoLocks()
  await prisma.oneTimeToken.deleteMany({ where: { user_id: { in: users } } })
  await prisma.demoSession.deleteMany({ where: { generation_id: { in: generations } } })
  await prisma.demoGrant.deleteMany({ where: { sandbox_id: { in: sandboxes } } })
  await prisma.room.deleteMany({ where: { id: { in: rooms } } })
  await prisma.user.deleteMany({ where: { id: { in: users } } })
  await prisma.demoGeneration.deleteMany({ where: { id: { in: generations } } })
  await prisma.demoSandbox.deleteMany({ where: { id: { in: sandboxes } } })
  await prisma.$disconnect(); vi.unstubAllEnvs()
})
const request = (path: string, token: string, body?: unknown) => fetch(base + path, { method: body === undefined ? "GET" : "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
describe("shared production demo boundary", () => {
  it("runs ordinary authentication and restricted demo exchange together", async () => {
    const auth = app.get(AuthService), policy = app.get(ApplicationPolicy)
    expect(() => policy.assertStandardAuthentication()).not.toThrow()
    const ordinary = auth.issueAccessToken(ordinaryId)
    expect((await request(`/api/v1/rooms/${realRoom}`, ordinary)).status).toBe(200)
    expect((await request(`/api/v1/rooms/${demo.room}`, demo.token)).status).toBe(200)
    const exchange = await fetch(base + "/api/v1/demo/exchange", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: demo.secret }) })
    expect(exchange.status).toBe(201)
    const credentials = await exchange.json()
    expect(auth.verifyAccessToken(credentials.accessToken).restriction?.kind).toBe("demo")
    const refreshed = await auth.rotateRefreshToken(credentials.refreshToken)
    expect(auth.verifyAccessToken(refreshed.accessToken)).toMatchObject({ userId: demo.user, restriction: { kind: "demo" } })
  })
  it("keeps demo signing independent and rejects demo accounts using ordinary credentials", async () => {
    const auth = app.get(AuthService)
    const parts = demo.token.split(".")
    const signature = createHmac("sha256", process.env.JWT_SECRET!).update(`${parts[0]}.${parts[1]}`).digest("base64url")
    expect(() => auth.verifyAccessToken(`${parts[0]}.${parts[1]}.${signature}`)).toThrow()
    const unscoped = auth.issueAccessToken(demo.user)
    expect((await request(`/api/v1/rooms/${demo.room}`, unscoped)).status).toBe(401)
    const saved = process.env.JWT_SECRET!
    try {
      process.env.JWT_SECRET = "existing-key"
      const token = auth.issueAccessToken(ordinaryId)
      expect(auth.verifyAccessToken(token).userId).toBe(ordinaryId)
      expect(auth.verifyAccessToken(demo.token).restriction?.kind).toBe("demo")
    } finally { process.env.JWT_SECRET = saved }
  })
  it("denies other demos, real Rooms, global discovery, invitations and foreign destinations", async () => {
    for (const target of [realRoom, second.room]) expect((await request(`/api/v1/rooms/${target}`, demo.token)).status).toBe(403)
    expect((await request("/api/v1/users/search", demo.token)).status).toBe(403)
    expect((await request(`/api/v1/rooms/${demo.room}/future-capability`, demo.token)).status).toBe(403)
    expect((await request(`/api/v1/rooms/${demo.room}/member-invitations`, demo.token, {})).status).toBe(403)
    expect((await request("/api/v1/projects", demo.token, { roomIds: [realRoom] })).status).toBe(403)
    expect((await request("/api/v1/projects", demo.token, { roomIds: [demo.room] })).status).toBe(201)
    const ordinary = app.get(AuthService).issueAccessToken(ordinaryId)
    expect((await request(`/api/v1/rooms/${demo.room}`, ordinary)).status).toBe(403)
    expect((await request("/api/v1/users/search", ordinary)).status).toBe(200)
  })
  it("enforces the same resource boundary for non-HTTP callers", async () => {
    const policy = app.get(ApplicationPolicy), identity = app.get(AuthService).verifyAccessToken(demo.token)
    await expect(policy.allowsResource(identity, "room", second.room)).resolves.toBe(false)
    await expect(policy.allowsResource(identity, "room", realRoom)).resolves.toBe(false)
    await expect(policy.allowsResource(identity, "room", demo.room)).resolves.toBe(true)
    await expect(app.get(DemoScopeService).allows(identity, "user", ordinaryId)).resolves.toBe(false)
    await expect(policy.allowsExternalDelivery(demo.user)).resolves.toBe(false)
    await expect(policy.allowsExternalDelivery(ordinaryId)).resolves.toBe(true)
    await expect(policy.allowsExternalDelivery(second.user)).resolves.toBe(false)
  })
  it("suppresses delivery and telemetry in demo work without changing concurrent ordinary work", async () => {
    const { policy, release } = DemoModule.configureRuntime()
    try {
      expect(policy.allowExternalDelivery).toBe(true)
      const identity = app.get(AuthService).verifyAccessToken(demo.token)
      await app.get(ApplicationPolicy).withSession(identity, "request", async () => {
        expect(runtimePolicy().allowExternalDelivery).toBe(false)
        expect(runtimePolicy().allowTelemetry).toBe(false)
        await withRuntimeContext({ allowTelemetry: false }, async () => expect(runtimePolicy().allowTelemetry).toBe(false))
      })
      expect(runtimePolicy().allowExternalDelivery).toBe(true)
      expect(runtimePolicy().allowTelemetry).toBe(true)
    } finally { release() }
  })
})
