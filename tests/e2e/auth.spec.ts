import { openEmailSignIn } from "./fixtures/signIn";
import { expect, test } from "./fixtures/integration";
import { latestOtp } from "./fixtures/otp";
import { createUserCommunityFixture } from "./fixtures/factory";
import { workerEmail } from "./config";

test.use({ storageState: { cookies: [], origins: [] } });

test("authenticate through the browser", async ({ page }) => {
  test.setTimeout(30_000);
  // Keep OTP cooldowns independent of the worker authentication fixture.
  const email = workerEmail("browser-auth");

  await createUserCommunityFixture({ email });

  // Ensure no stale tokens trigger refresh loops in the login request.
  await page.context().clearCookies();
  await page.goto("/auth");
  await page.evaluate(() => {
    localStorage.removeItem("afire.preview.session");
  });

  await openEmailSignIn(page);
  await page.getByPlaceholder("you@example.com").fill(email);
  await expect(page.getByPlaceholder("you@example.com")).toHaveValue(email);
  const requested = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1/auth/request_otp" &&
    response.request().method() === "POST",
  );
  await page.getByRole("button", { name: /^sign in$/i }).click();
  const response = await requested;
  expect(response.ok(), `OTP request returned HTTP ${response.status()}`).toBe(true);
  await expect(page).toHaveURL(/\/auth\/verify\?email=/, { timeout: 8_000 });
  await expect(page.getByRole("heading", { name: /enter code/i })).toBeVisible({ timeout: 8_000 });

  const otp = await latestOtp(email, 30, 300);
  const otpInput = page.getByRole("textbox").first();
  await otpInput.fill("");
  await otpInput.type(otp);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 8_000 });
  await expect
    .poll(() =>
      page.evaluate(
        () => {
          const session = JSON.parse(localStorage.getItem("afire.preview.session") || "null");
          return Boolean(session?.accessToken && session?.refreshToken);
        },
      ),
    )
    .toBe(true);
});
