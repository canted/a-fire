import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/ui";
import type { ProjectDetail } from "../../../frontend/src/lib/api/projectEntries";

async function fixture(page: Page, viewer: "owner" | "accepted" | "pending" = "owner") {
  const owner = { id: 1, username: "Rowan" }, member = { id: 2, username: "Maya" };
  let participation = viewer;
  const project: ProjectDetail = {
    id: 42, name: "Evening studies", owner, participants: [member], pending_participants: [], rooms: [], entries: [],
    updated_at: "2026-11-06T12:00:00Z", can_edit: viewer === "owner", can_add_material: viewer !== "pending", viewer_participation: viewer,
  };
  const writes: string[] = [];
  await page.addInitScript(() => localStorage.setItem("afire.preview.session", JSON.stringify({
    accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: 1, exp: 4102444800 }))}.fixture`, refreshToken: "fixture-refresh",
  })));
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const request = route.request(), path = new URL(request.url()).pathname.replace(/^\/api/, "");
    let json: unknown = {};
    if (request.method() !== "GET") writes.push(`${request.method()} ${path}`);
    if (path === "/v1/projects/42/invitations") {
      const { username } = request.postDataJSON();
      if (username === "missing") return route.fulfill({ status: 404, json: { message: "User not found" } });
      project.pending_participants = [{ id: 3, username }];
      json = project;
    } else if (path.startsWith("/v1/projects/42/participants/")) {
      const id = Number(path.split("/").at(-1));
      project.pending_participants = project.pending_participants.filter(person => person.id !== id);
      project.participants = project.participants.filter(person => person.id !== id);
      json = project;
    } else if (path.endsWith("/participation/accept")) {
      participation = "accepted";
      Object.assign(project, { viewer_participation: "accepted", invitation_only: false, can_add_material: true });
      json = project;
    } else if (path.endsWith("/participation/decline")) {
      json = { id: 42, viewer_participation: "declined" };
    } else if (path === "/v1/projects/42") json = participation === "pending"
      ? { ...project, participants: [], entries: [], invitation_only: true } : project;
    else if (path === "/v1/projects/42/entries") json = { entries: [], nextCursor: null };
    else if (path === "/v1/projects") json = { projects: [project], nextCursor: null };
    else if (path === "/v1/memberships") json = { user: owner, memberships: [] };
    else if (path === "/v1/unseen/count") json = { total: 0, entries: 0, replies: 0 };
    else if (path === "/v1/notices") json = { items: [], nextCursor: null };
    await route.fulfill({ json });
  });
  return writes;
}

for (const width of [320, 1280]) {
  test(`owner invites, cancels and removes members at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await fixture(page);
    await page.goto("/app/projects/42");
    await page.getByRole("button", { name: "Project options", exact: true }).click();
    await page.getByRole("menuitem", { name: "Project members", exact: true }).click();
    await expect(page).toHaveURL(/\/projects\/42\/members$/);
    const username = page.getByRole("textbox", { name: "Member username", exact: true });
    const send = page.getByRole("button", { name: "Send invitation", exact: true });
    await expect(send).toBeDisabled();
    await username.fill("missing");
    await send.click();
    await expect(page.getByRole("alert")).toContainText("User not found");
    await expect(username).toHaveValue("missing");
    await username.fill("Jon");
    await username.press("Enter");
    await expect(page.getByText("Invitation sent to Jon.", { exact: true })).toBeVisible();
    await expect(username).toHaveValue("");
    await expect(page.getByRole("heading", { name: "Pending invitations (1)", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`members-${width}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Cancel invitation for Jon", exact: true }).click();
    await expect(page.getByText("No pending invitations.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Remove Maya", exact: true }).click();
    await page.getByRole("button", { name: "Keep member", exact: true }).click();
    expect(writes.filter(value => value.endsWith("participants/2"))).toHaveLength(0);
    await page.getByRole("button", { name: "Remove Maya", exact: true }).click();
    await page.getByRole("button", { name: "Confirm removal", exact: true }).click();
    await expect(page.getByText("No other members yet.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Back to project", exact: true }).click();
    await expect(page).toHaveURL(/\/projects\/42$/);
    expect(writes).toContain("POST /v1/projects/42/invitations");
    expect(writes).toContain("DELETE /v1/projects/42/participants/3");
    expect(writes).toContain("DELETE /v1/projects/42/participants/2");
  });
}

test("accepted members can see members without management controls", async ({ page }) => {
  const writes = await fixture(page, "accepted");
  await page.goto("/app/projects/42");
  await page.getByRole("button", { name: "Project options", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Project settings", exact: true })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Project members", exact: true }).click();
  await expect(page.getByText("Maya", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Member username" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove Maya" })).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const response of ["accept", "decline"] as const) {
  test(`invitee can ${response} from their Projects list`, async ({ page }) => {
    test.slow();
    const writes = await fixture(page, "pending");
    await page.goto("/app/projects", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Evening studies/ }).click();
    await expect(page.getByRole("heading", { name: "Join this project", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Project options" })).toHaveCount(0);
    await page.getByRole("button", { name: response === "accept" ? "Accept invitation" : "Decline", exact: true }).click();
    if (response === "accept") {
      await expect(page.getByRole("button", { name: "Add entry", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Join this project" })).toHaveCount(0);
    } else await expect(page).toHaveURL(/\/app\/projects$/);
    expect(writes).toContain(`POST /v1/projects/42/participation/${response}`);
  });
}
