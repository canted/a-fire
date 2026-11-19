import "reflect-metadata";
import { Controller, Get, Module, UseGuards } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, expect, it, vi } from "vitest";
import { AuthModule } from "@server/api/v1/auth/auth.module";
import { AuthService } from "@server/api/v1/auth/auth.service";
import { AuthGuard } from "@server/api/v1/auth/auth.guard";
import { MediaAuthGuard } from "@server/api/v1/auth/media-auth.guard";
import { DemoModule } from "@server/demo/demo.module";
import { DemoAccessService } from "@server/demo/demo-access.service";
import { PrismaService } from "@server/prisma/prisma.service";
import { runtimePolicy } from "@server/runtime/runtime-policy";
import { MailerService } from "@server/mailer/mailer.service";

@Controller("policy-test")
class PrivateController {
  @Get("private") @UseGuards(AuthGuard) read() { return { ok: true }; }
  @Get("media") @UseGuards(MediaAuthGuard) media() { return { ok: true }; }
}
@Module({ imports: [AuthModule], controllers: [PrivateController] })
class OrdinaryApp {}
@Module({ imports: [DemoModule.runtime(), AuthModule], controllers: [PrivateController] })
class DemoApp {}

afterAll(() => vi.unstubAllEnvs());

it("can unregister the demo implementation while preserving ordinary auth and rejecting retained demo credentials", async () => {
  vi.stubEnv("DEMO_MODE", "isolated");
  vi.stubEnv("JWT_SECRET", "module-removal-secret-with-at-least-thirty-two-characters");
  const demoApp = await NestFactory.create(DemoApp, { logger: false, abortOnError: false });
  const ordinaryApp = await NestFactory.create(OrdinaryApp, { logger: false, abortOnError: false });
  const db = ordinaryApp.get(PrismaService), now = new Date();
  const sandbox = await db.demoSandbox.create({ data: { label: `remove-module-${crypto.randomUUID()}` } });
  const generation = await db.demoGeneration.create({ data: { sandbox_id: sandbox.id, status: "ready", template_version: "module-test" } });
  const demoUser = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.invalid`, username: "Sample", demo_generation_id: generation.id, created_at: now, updated_at: now } });
  const normalUser = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, username: "Ordinary", created_at: now, updated_at: now } });
  try {
    await db.demoGeneration.update({ where: { id: generation.id }, data: { manifest: { alexId: demoUser.id, roomId: 123 } } });
    await db.demoSandbox.update({ where: { id: sandbox.id }, data: { active_generation_id: generation.id } });
    const access = demoApp.get(DemoAccessService);
    const grant = await access.createGrant(sandbox.id);
    const { session } = await access.exchange(grant.secret);
    const demoAuth = demoApp.get(AuthService), normalAuth = ordinaryApp.get(AuthService);
    const demoToken = demoAuth.issueAccessToken(demoUser.id, session);
    const demoRefresh = await demoAuth.issueRefreshToken(demoUser.id, undefined, session);
    const normalToken = normalAuth.issueAccessToken(normalUser.id);
    const normalRefresh = await normalAuth.issueRefreshToken(normalUser.id);
    expect(() => normalAuth.verifyAccessToken(demoToken)).toThrow("Session unavailable");
    await expect(normalAuth.rotateRefreshToken(demoRefresh)).rejects.toThrow("Session unavailable");
    await expect(normalAuth.issueRefreshToken(demoUser.id)).rejects.toThrow("Session unavailable");
    const mailer = ordinaryApp.get(MailerService);
    const send = vi.spyOn(mailer, "sendOtpEmail").mockResolvedValue();
    await expect(normalAuth.requestOtp(demoUser.email)).rejects.toThrow("Session unavailable");
    expect(send).not.toHaveBeenCalled();
    await expect(normalAuth.rotateRefreshToken(normalRefresh)).resolves.toHaveProperty("accessToken");
    await ordinaryApp.listen(0, "127.0.0.1");
    const base = await ordinaryApp.getUrl();
    expect((await fetch(base + "/policy-test/private", { headers: { authorization: `Bearer ${normalToken}` } })).status).toBe(200);
    expect((await fetch(base + "/policy-test/private", { headers: { authorization: `Bearer ${demoToken}` } })).status).toBe(401);
    expect((await fetch(base + "/policy-test/media", { headers: { cookie: `afire_media_token=${demoToken}` } })).status).toBe(401);
    expect((await fetch(base + "/api/v1/demo/exchange", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret: grant.secret }) })).status).toBe(404);
  } finally {
    await demoApp.close(); await ordinaryApp.close();
    // Each app closes its own Prisma provider; use a separate short-lived cleanup client.
    const cleanup = new PrismaService();
    try {
      await cleanup.oneTimeToken.deleteMany({ where: { user_id: { in: [demoUser.id, normalUser.id] } } });
      await cleanup.demoSession.deleteMany({ where: { generation_id: generation.id } });
      await cleanup.demoGrant.deleteMany({ where: { sandbox_id: sandbox.id } });
      await cleanup.user.deleteMany({ where: { id: { in: [demoUser.id, normalUser.id] } } });
      await cleanup.demoGeneration.delete({ where: { id: generation.id } });
      await cleanup.demoSandbox.delete({ where: { id: sandbox.id } });
    } finally { await cleanup.$disconnect(); }
  }
});

it("installs process behavior only at the explicit module startup hook and restores normal defaults", async () => {
  vi.stubEnv("DEMO_MODE", "isolated");
  expect(runtimePolicy().allowExternalDelivery).toBe(true);
  const transport = { sendMail: vi.fn().mockResolvedValue({}) };
  const mailer = new MailerService();
  Object.assign(mailer, { transport });
  const configured = DemoModule.configureRuntime();
  try {
    expect(configured.policy.allowExternalDelivery).toBe(false);
    expect(configured.policy.allowTelemetry).toBe(false);
    expect(configured.policy.allowCollaborativeNotes).toBe(false);
    expect(configured.policy.allowAgentAuthorization).toBe(false);
    expect(configured.policy.loadEnvironment).toBe(false);
    await mailer.sendOtpEmail("controlled@example.test", "123456");
    expect(transport.sendMail).not.toHaveBeenCalled();
  } finally { configured.release(); }
  expect(runtimePolicy().allowExternalDelivery).toBe(true);
  expect(runtimePolicy().allowAgentAuthorization).toBe(true);
  await mailer.sendOtpEmail("controlled@example.test", "123456");
  expect(transport.sendMail).toHaveBeenCalledOnce();
});
