import "reflect-metadata";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { chromium, type Browser, type Page } from "@playwright/test";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { PrismaService } from "@server/prisma/prisma.service";
import {
  PasskeysService,
  PasskeyRateLimit,
  passkeyConfiguration,
} from "@server/api/v1/auth/passkeys.service";
const prisma = new PrismaService();
const service = new PasskeysService();
Object.assign(service, { prisma });
let browser: Browser,
  page: Page,
  server: Server,
  userId: number,
  otherId: number;
let key: RegistrationResponseJSON;
const ceremonyIds: string[] = [];
const originalOrigins = process.env.WEBAUTHN_ORIGINS,
  originalRP = process.env.WEBAUTHN_RP_ID;
beforeAll(async () => {
  server = createServer((_, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end("<!doctype html><title>Passkey integration</title>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  process.env.WEBAUTHN_ORIGINS = `http://localhost:${address.port}`;
  process.env.WEBAUTHN_RP_ID = "localhost";
  const now = new Date();
  for (const index of [0, 1]) {
    const user = await prisma.user.create({
      data: {
        email: `${crypto.randomUUID()}@passkeys.test`,
        username: `Passkey ${index}`,
        created_at: now,
        updated_at: now,
      },
    });
    if (index === 0) userId = user.id;
    else otherId = user.id;
  }
  browser = await chromium.launch();
  page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(process.env.WEBAUTHN_ORIGINS);
  await page.addScriptTag({
    path: "node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js",
  });
}, 30_000);
afterAll(async () => {
  await browser?.close();
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.passkeyChallenge.deleteMany({
    where: {
      OR: [
        { user_id: { in: [userId, otherId].filter(Boolean) } },
        { id: { in: ceremonyIds } },
      ],
    },
  });
  await prisma.user.deleteMany({
    where: { id: { in: [userId, otherId].filter(Boolean) } },
  });
  await prisma.$disconnect();
  if (originalOrigins === undefined) delete process.env.WEBAUTHN_ORIGINS;
  else process.env.WEBAUTHN_ORIGINS = originalOrigins;
  if (originalRP === undefined) delete process.env.WEBAUTHN_RP_ID;
  else process.env.WEBAUTHN_RP_ID = originalRP;
});
async function assertion() {
  const request = await service.authenticationOptions();
  ceremonyIds.push(request.challengeId);
  const response = (await page.evaluate(
    async (options) =>
      (window as any).SimpleWebAuthnBrowser.startAuthentication({
        optionsJSON: options,
      }),
    request.options,
  )) as AuthenticationResponseJSON;
  return { request, response };
}
it("does not prompt existing accounts to enroll passkeys", async () => {
  expect(await service.list(userId)).toEqual({ passkeys: [], prompt: false });
  expect(await service.list(otherId)).toEqual({ passkeys: [], prompt: false });
});
it("creates discoverable, verified passkeys, excludes existing keys, and supports multiple", async () => {
  for (const name of ["Personal phone", "Backup key"]) {
    const request = await service.registrationOptions(userId);
    expect(request.options.authenticatorSelection).toMatchObject({
      residentKey: "required",
      userVerification: "required",
    });
    expect(request.options.excludeCredentials).toHaveLength(
      name === "Personal phone" ? 0 : 1,
    );
    // A second authenticator represents a second device/provider.
    if (name === "Backup key") {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("WebAuthn.enable");
      await cdp.send("WebAuthn.addVirtualAuthenticator", {
        options: {
          protocol: "ctap2",
          transport: "usb",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      });
    }
    // Avoid the existing provider's duplicate-key exclusion in this test's second ceremony.
    const options = { ...request.options, excludeCredentials: [] };
    key = (await page.evaluate(
      async (optionsJSON) =>
        (window as any).SimpleWebAuthnBrowser.startRegistration({
          optionsJSON,
        }),
      options,
    )) as RegistrationResponseJSON;
    await service.register(userId, request.challengeId, key, name);
    await expect(
      service.register(userId, request.challengeId, key, name),
    ).rejects.toThrow("expired");
  }
  const listed = await service.list(userId);
  expect(listed.prompt).toBe(false);
  expect(listed.passkeys.map((item) => item.name)).toEqual([
    "Personal phone",
    "Backup key",
  ]);
  expect(listed.passkeys[0]).not.toHaveProperty("public_key");
}, 20_000);
it("authenticates without email, checks signatures and rejects challenge replay", async () => {
  const { request, response } = await assertion();
  expect(request.options.allowCredentials || []).toHaveLength(0);
  expect(await service.authenticate(request.challengeId, response)).toBe(
    userId,
  );
  await expect(
    service.authenticate(request.challengeId, response),
  ).rejects.toThrow("expired");
  const invalid = await assertion();
  invalid.response.response.signature =
    Buffer.from("invalid").toString("base64url");
  await expect(
    service.authenticate(invalid.request.challengeId, invalid.response),
  ).rejects.toThrow("Could not verify");
});
it("rejects mismatched account, ceremony purpose, expired challenge and origin", async () => {
  const enrollment = await service.registrationOptions(userId);
  await expect(
    service.register(otherId, enrollment.challengeId, key, "Stolen"),
  ).rejects.toThrow("expired");
  await expect(
    service.authenticate(
      enrollment.challengeId,
      {} as AuthenticationResponseJSON,
    ),
  ).rejects.toThrow("expired");
  await prisma.passkeyChallenge.update({
    where: { id: enrollment.challengeId },
    data: { expires_at: new Date(0) },
  });
  await expect(
    service.register(userId, enrollment.challengeId, key, "Expired"),
  ).rejects.toThrow("expired");
  const invalid = await assertion();
  const data = JSON.parse(
    Buffer.from(
      invalid.response.response.clientDataJSON,
      "base64url",
    ).toString(),
  );
  data.origin = "https://attacker.example";
  invalid.response.response.clientDataJSON = Buffer.from(
    JSON.stringify(data),
  ).toString("base64url");
  await expect(
    service.authenticate(invalid.request.challengeId, invalid.response),
  ).rejects.toThrow("Could not verify");
  const unknown = await assertion();
  unknown.response.id = Buffer.from(crypto.randomUUID()).toString("base64url");
  await expect(service.authenticate(unknown.request.challengeId, unknown.response)).rejects.toThrow("No account found for this passkey");
  const wrongHandle = await assertion();
  wrongHandle.response.response.userHandle = "wrong-account";
  await expect(
    service.authenticate(wrongHandle.request.challengeId, wrongHandle.response),
  ).rejects.toThrow("Could not verify");
});
it("scopes removal to the owner and keeps email recovery available after the last key", async () => {
  const keys = (await service.list(userId)).passkeys;
  await expect(service.remove(otherId, keys[0].id)).rejects.toThrow(
    "not found",
  );
  for (const key of keys) await service.remove(userId, key.id);
  expect((await service.list(userId)).passkeys).toEqual([]);
  expect(
    await prisma.user.findUnique({ where: { id: userId } }),
  ).not.toBeNull();
});
it("bounds request volume and rejects insecure configuration", () => {
  const limiter = new PasskeyRateLimit();
  for (let i = 0; i < 30; i++) limiter.check("test-ip");
  expect(() => limiter.check("test-ip")).toThrow("Too many attempts");
  const origin = process.env.WEBAUTHN_ORIGINS;
  process.env.WEBAUTHN_ORIGINS = "http://attacker.example";
  expect(passkeyConfiguration).toThrow("Invalid WebAuthn");
  process.env.WEBAUTHN_ORIGINS = origin;
});
