import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/ui";
import { homeFixture } from "../../../frontend/.storybook/homeFixture.mjs";

async function fixture(page: Page, tasks: number, feedback: boolean, roomCount = 1, recentReply = false) {
  const snapshot = homeFixture(tasks, feedback);
  snapshot.recentRooms = ["Music Workshop", "Print Studio", "Field Notes", "Extra Room"].slice(0, roomCount).map((name, index) => ({ id: String(7 + index), name, unseenCount: 0 }));
  if (recentReply && snapshot.recentFeedback) {
    snapshot.recentFeedback.activityAt = "2026-11-10T12:00:00Z";
    snapshot.recentEntries![1].entry = { ...snapshot.recentEntries![1].entry, kind: "feedback", source_author_name: "Maya", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: snapshot.recentFeedback.preview }] }] } };
  }
  await page.addInitScript(() => {
    localStorage.setItem("afire.preview.session", JSON.stringify({ accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: 1, exp: 4102444800 }))}.fixture`, refreshToken: "fixture-refresh" }));
  });
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    const body = path === "/v1/projects/home" ? snapshot
      : path === "/v1/rounds/10" ? snapshot.rounds[0]?.detail
      : path === "/v1/memberships" ? { user: { id: 1, username: "Rowan" }, memberships: [] }
      : path === "/v1/unseen/count" ? { total: 0, entries: 0, replies: 0 }
      : path === "/v1/notices" ? { items: [], nextCursor: null } : {};
    await route.fulfill({ json: body });
  });
}

for (const width of [320, 1280]) {
  for (const count of [1, 3, 5]) {
    test(`Home uses content-only mosaics with ${count} Room tiles at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await fixture(page, count === 1 ? 0 : count - 1, count > 1);
      await page.goto("/app");
      const rooms = page.getByTestId("home-room-tiles");
      const projects = page.getByTestId("home-project-tiles");
      await expect(rooms).toBeVisible();
      await expect(rooms.locator(":scope > div > div")).toHaveCount(count);
      await expect(projects.locator(":scope > div > div")).toHaveCount(4);
      await expect(page.getByText("THIS YEAR", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "View your project activity" })).toHaveCount(0);
      const grid = rooms.locator(":scope > div");
      const metrics = await grid.evaluate(element => {
        const boxes = [...element.children].map(child => {
          const { x, y, width, height } = child.getBoundingClientRect();
          return { x, y, width, height };
        });
        return { boxes, gap: parseFloat(getComputedStyle(element).gap), width: element.getBoundingClientRect().width };
      });
      expect(metrics.gap).toBe(4);
      if (count === 1) expect(metrics.boxes[0].width).toBeCloseTo(metrics.width, 0);
      else {
        expect(metrics.boxes[1].x).toBeCloseTo(metrics.boxes[0].x + metrics.boxes[0].width + 4, 0);
        expect(metrics.boxes[0].height).toBeCloseTo(metrics.boxes[1].height * 2 + 4, 0);
        if (count === 5) expect(metrics.boxes[0].width).toBeCloseTo(metrics.boxes[1].width * 2 + 4, 0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`home-${count}-${width}.png`), fullPage: true });
      if (count === 1) {
        await rooms.getByRole("button", { name: "Music Workshop", exact: true }).click();
        await expect(page).toHaveURL(/\/app\/rooms\/7$/);
      } else {
        const task = rooms.getByRole("button").first();
        await task.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/app\/rounds\/10$/);
        await page.goBack();
        await page.getByRole("button", { name: "Feedback on your entry in Music Workshop" }).click();
        await expect(page).toHaveURL(/\/app\/entries\/301#reply-401$/);
      }
    });
  }
}


for (const width of [320, 1280]) {
  test(`Home falls back to three recent Rooms at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await fixture(page, 0, false, 4);
    await page.goto("/app");
    const rooms = page.getByTestId("home-room-tiles");
    await expect(rooms.getByRole("button")).toHaveCount(3);
    await expect(rooms.getByRole("button", { name: "Music Workshop", exact: true })).toBeVisible();
    await expect(rooms.getByRole("button", { name: "Print Studio", exact: true })).toBeVisible();
    await expect(rooms.getByRole("button", { name: "Field Notes", exact: true })).toBeVisible();
    await expect(rooms.getByRole("button", { name: "Extra Room", exact: true })).toHaveCount(0);
    const tiles = rooms.locator(":scope > div > div");
    const first = (await tiles.nth(0).boundingBox())!;
    const second = (await tiles.nth(1).boundingBox())!;
    const third = (await tiles.nth(2).boundingBox())!;
    expect(second.x).toBeCloseTo(first.x + first.width + 4, 0);
    expect(third.x).toBeCloseTo(second.x, 0);
    expect(third.y).toBeCloseTo(second.y + second.height + 4, 0);
    await page.screenshot({ path: testInfo.outputPath(`room-fallback-${width}.png`) });
    await rooms.getByRole("button", { name: "Field Notes", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/rooms\/9$/);
  });
}

for (const width of [390, 1280]) {
  test(`Home leads with newer feedback and preserves reply identity and Project color at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await fixture(page, 4, true, 1, true);
    await page.goto("/app");
    const rooms = page.getByTestId("home-room-tiles");
    const reply = rooms.getByRole("button").first();
    await expect(reply).toHaveAccessibleName("Feedback on your entry in Music Workshop");
    await expect(reply.getByText("Maya", { exact: true })).toBeVisible();
    await expect(rooms.getByText("Feedback", { exact: true })).toHaveCount(0);
    const text = reply.getByText(/Keep the pause/);
    expect(await text.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(40);
    const projects = page.getByTestId("home-project-tiles").locator(":scope > div > div");
    const projectColor = await projects.first().evaluate(element => getComputedStyle(element).backgroundColor);
    const savedReplyIcon = projects.nth(1).locator(":scope > div").last().locator("svg");
    expect(await savedReplyIcon.evaluate(element => getComputedStyle(element).color)).toBe(projectColor);
    await reply.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app\/entries\/301#reply-401$/);
  });
}
