import { testWebAuthnEnvironment } from "../../server/runtime/test-environment.mjs";
import { expect, test } from "./fixtures/integration";
import { prisma } from "./factories";
import { E2E_MEMBER_EMAIL } from "./config";

test.use({
  hasTouch: true,
  baseURL: testWebAuthnEnvironment(
    process.env.PLAYWRIGHT_BASE_URL ??
      `http://127.0.0.1:${process.env.TEST_FRONTEND_PORT ?? "5174"}`,
  ).WEBAUTHN_ORIGINS,
});
for (const width of [1280, 390]) {
  test(`passkeys enroll, manage and sign in explicitly at ${width}px`, async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Virtual WebAuthn authenticator requires Chromium CDP.",
    );
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: E2E_MEMBER_EMAIL },
    });
    await prisma.passkey.deleteMany({ where: { user_id: user.id } });
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const authenticatorOptions = {
      protocol: "ctap2" as const,
      transport: "internal" as const,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    };
    const first = await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: authenticatorOptions,
    });
    await page.goto("/app");
    await expect(
      page.getByRole("button", { name: "Your profile", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Add a passkey", exact: true }),
    ).toBeHidden();
    await page.goto("/app/profile");
    await page.getByRole("button", { name: "Passkeys", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Passkey name" })
      .fill("Personal phone");
    await page
      .getByRole("button", { name: "Add a passkey", exact: true })
      .click();
    await expect(page).toHaveURL(/\/app\/passkeys$/);
    await expect(
      page.getByText("Personal phone", { exact: true }),
    ).toBeVisible();
    await cdp.send("WebAuthn.removeVirtualAuthenticator", {
      authenticatorId: first.authenticatorId,
    });
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: authenticatorOptions,
    });
    await page.getByRole("textbox", { name: "Passkey name" }).fill("Laptop");
    await page
      .getByRole("button", { name: "Add a passkey", exact: true })
      .click();
    await expect(page.getByText("Laptop", { exact: true })).toBeVisible();
    await page.screenshot({
      path: `tests/e2e/reports/passkeys-${width}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Back to profiles" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Use a passkey", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Email address" }),
    ).toBeVisible();
    await page.keyboard.press("Tab");
    await page
      .getByRole("button", { name: "Use a passkey", exact: true })
      .click();
    await expect(page).toHaveURL(/\/app\/profile$/);
    await expect(
      page.getByRole("heading", { name: "Add a passkey", exact: true }),
    ).toBeHidden();
    await page.goto("/app/passkeys");
    await page
      .getByRole("button", { name: "Remove Personal phone", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Remove passkey", exact: true })
      .click();
    await expect(
      page.getByText("Personal phone", { exact: true }),
    ).toBeHidden();
    await expect(page.getByText("Laptop", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Laptop", { exact: true })).toBeVisible();
    await prisma.passkey.deleteMany({ where: { user_id: user.id } });
  });
}
