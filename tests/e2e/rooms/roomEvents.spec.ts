import { test, expect } from "../fixtures/integration";
import { createUserCommunityFixture } from "../fixtures/factory";
import { prisma } from "../factories";
import { E2E_MEMBER_EMAIL } from "../config";

for (const width of [1280, 390]) {
  test(`Room events load, paginate, recover, and link to real Rounds at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const fixture = await createUserCommunityFixture({ email: E2E_MEMBER_EMAIL, roomName: `Event history ${crypto.randomUUID()}`, skipEmailCleanup: true });
    for (let index = 0; index < 8; index++) {
      await prisma.room.update({ where: { id: fixture.roomId }, data: { name: `Event Studio ${index}` } });
    }
    const now = new Date();
    const round = await prisma.round.create({ data: { room_id: fixture.roomId, host_id: fixture.userId, name: "Small gestures history", status: "archived", started_at: now, closed_at: now, created_at: now, updated_at: now } });
    try {
      const read = page.waitForResponse(response => response.url().includes(`/rooms/${fixture.roomId}/events`) && response.status() === 200);
      await page.goto(`/app/rooms/${fixture.roomId}`, { waitUntil: "domcontentloaded" });
      const response = await read;
      const first = await response.json();
      await page.getByRole("button", { name: "I’ll explore", exact: true }).click();
      expect(first.events).toHaveLength(5);
      expect(first.nextCursor).toBeTruthy();
      const roundLink = page.getByRole("link", { name: "Small gestures history", exact: true });
      await expect(roundLink).toHaveAttribute("href", `/app/rounds/${round.id}`);
      await expect(page.getByText(/^Room renamed from/)).toHaveCount(4);
      let failEarlier = true;
      await page.route(`**/rooms/${fixture.roomId}/events?cursor=*`, async route => {
        if (failEarlier) await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "Unavailable" }) });
        else await route.continue();
      });
      await page.getByRole("button", { name: "Earlier history", exact: true }).click();
      await expect(page.getByText("Could not load Room history.", { exact: true })).toBeVisible();
      failEarlier = false;
      await page.getByRole("button", { name: "Retry history", exact: true }).click();
      await expect(page.getByText(/^Room renamed from/)).toHaveCount(8);
      await page.getByRole("button", { name: "Earlier history", exact: true }).click();
      await expect(page.getByText("Room created", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Show recent history", exact: true })).toBeVisible();
      await roundLink.click();
      await expect(page).toHaveURL(new RegExp(`/app/rounds/${round.id}$`));
      await expect(page.getByText("Small gestures history", { exact: true }).first()).toBeVisible();
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`/app/rooms/${fixture.roomId}$`));
      await expect(roundLink).toBeVisible();
    } finally {
      await prisma.round.delete({ where: { id: round.id } });
      // The worker account and session are reused by the next test.
      await prisma.document.deleteMany({ where: { docable_type: "Post", docable_id: { in: [fixture.entryId, fixture.sourceEntryId] } } });
      await prisma.entry.deleteMany({ where: { id: { in: [fixture.entryId, fixture.sourceEntryId] } } });
      await prisma.project.delete({ where: { id: fixture.projectId } });
      await prisma.roomMembership.deleteMany({ where: { room_id: fixture.roomId } });
      await prisma.room.delete({ where: { id: fixture.roomId } });
    }
  });
}
