import { expect, type Page } from "@playwright/test";

/** Email is available immediately; no passkey ceremony is needed. */
export async function openEmailSignIn(page: Page) {
  await expect(page.getByRole("textbox", { name: "Email address", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Use a passkey", exact: true })).toBeVisible();
}
