import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/ui";

async function fixture(page: Page, { pending = false, empty = false, readOnly = false } = {}) {
  await page.addInitScript(() => {
    localStorage.setItem("afire.preview.session", JSON.stringify({
      accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: "1", exp: 4102444800 }))}.fixture`, refreshToken: "fixture-refresh",
    }));
  });
  const user = { id: 1, username: "Alex" };
  const entry = { id: 301, kind: "material", author: user, created_at: "2026-11-10T12:00:00Z", updated_at: "2026-11-10T12:00:00Z",
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Leaving a little more space before the final line." }] }] },
    format: "mixed_media", format_data: { title: "Leaving room" }, can_edit: !readOnly, can_share: !readOnly, submissions: [] };
  const project = { id: 12, name: "The spaces between", owner: user, participants: [], pending_participants: [], rooms: [],
    updated_at: "2026-11-10T12:00:00Z", can_edit: !readOnly, can_add_material: !readOnly,
    viewer_participation: pending ? "pending" : readOnly ? "accepted" : "owner", invitation_only: pending, entries: empty ? [] : [entry] };
  await page.route(url => url.pathname.startsWith("/api/"), route => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/api/v1/memberships" ? { user, memberships: [] }
      : path === "/api/v1/projects" ? { projects: [], nextCursor: null }
      : path === "/api/v1/projects/12" ? project
      : path === "/api/v1/projects/12/entries" ? { entries: project.entries, nextCursor: null }
      : path === "/api/v1/unseen/count" ? { total: 0, entries: 0, replies: 0 } : {};
    return route.fulfill({ json: value });
  });
}

for (const first of ["/app/projects", "/app/projects/new", "/app/projects/12"]) {
  test(`Project introduction is shared when first opened at ${first}`, async ({ page }, info) => {
    test.setTimeout(45_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await fixture(page);
    await page.goto(first);
    const intro = page.getByRole("dialog", { name: "A space for your work", exact: true });
    await expect(intro).toBeVisible();
    await expect(intro).toContainText("private to their participants");
    await intro.getByRole("button", { name: "I’ll explore", exact: true }).click();
    await expect(intro).toBeHidden();
    for (const path of ["/app/projects", "/app/projects/new", "/app/projects/12"]) {
      await page.goto(path);
      await expect(page.getByRole("button", { name: path.endsWith("/new") ? "Create project" : "Back to home", exact: true })).toBeVisible();
      await expect(intro).toBeHidden();
    }
    await page.getByRole("button", { name: "Project guide", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Follow your progress", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Choose who’s involved", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Share a piece", exact: true })).toBeVisible();
    if (first === "/app/projects/12" && info.project.name === "ui-chromium") {
      await page.screenshot({ path: "/private/tmp/afire-project-integrated-tour-mobile.png", fullPage: false });
    }
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Choose who’s involved", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Project options", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Choose who’s involved", exact: true })).toBeHidden();
    await expect(page.getByRole("menuitem", { name: "Project members", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(intro).toBeHidden();
    await expect(page.getByRole("button", { name: "Project guide", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole("button", { name: "Project guide", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Follow your progress", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "I’ll explore", exact: true }).click();
  });
}

test("Project tour skips missing pieces and sharing controls", async ({ page }) => {
  test.setTimeout(30_000);
  await fixture(page, { empty: true, readOnly: true });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/app/projects/12");
  await page.getByRole("button", { name: "Show me around", exact: true }).click();
  const tip = page.getByRole("dialog", { name: "Choose who’s involved", exact: true });
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("1 of 1");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(tip).toBeHidden();
  await expect(page.getByRole("button", { name: "Add entry", exact: true })).toBeHidden();
});

test("Pending Project invitations do not show or acknowledge the introduction", async ({ page }) => {
  test.setTimeout(30_000);
  await fixture(page, { pending: true });
  await page.goto("/app/projects/12");
  await expect(page.getByRole("heading", { name: "Join this project", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "A space for your work", exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: "Project guide", exact: true })).toBeHidden();
  await page.goto("/app/projects/new");
  await expect(page.getByRole("dialog", { name: "A space for your work", exact: true })).toBeVisible();
});
