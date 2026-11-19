import { expect, test } from "../fixtures/ui";
import { roomFixtures } from "./roomFixtures";

test.use({ hasTouch: true });

for (const width of [390, 1280]) {
  test(`member selection and email validation at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(45_000);
    await page.setViewportSize({ width, height: 844 });
    await roomFixtures(page);
    await page.route("**/v2/rooms/7", route => route.fulfill({ json: {
      id: 7, name: "Lanterns", owner_id: 2, access: { can_manage: true },
    } }));
    const invites: object[] = [];
    await page.route("**/v1/invites?*", route => route.fulfill({ json: { invites, permissions: {} } }));
    await page.route("**/v1/invites/suggestions?*", route => route.fulfill({ json: { suggestions: [
      ["Mira Stone", "Great Hall", "Field recordings", "Weekend print workshop"],
      ["Mia Vega", "Print studio"], ["Micah Green", "Great Hall"],
      ["Mika Tan", "Ceramics", "Field recordings"], ["Miles Hart", "Print studio"],
      ["Mina Park", "Great Hall"], ["Milo Wood", "Field recordings"],
      ["Miriam Bell", "Print studio", "Great Hall"],
    ].map(([name, ...rooms], index) => ({
      invitee_membership_id: 31 + index, display_name: name,
      shared_communities: rooms.map((room, id) => ({ id, name: room })),
    })) } }));
    await page.route("**/v1/invites", route => {
      invites.push({ id: 1, recipient_label: "Mira Stone", recipient_user: { avatar_url: null }, status: "active",
        created_at: "2026-11-16T23:00:00Z" });
      return route.fulfill({ json: {} });
    });
    await page.goto("/app/rooms/7/settings#invites");
    const field = page.getByRole("textbox", { name: "Invite email or person" });
    const send = page.getByRole("button", { name: "Send invite", exact: true });
    await field.fill("Mi");
    await expect(send).toBeDisabled();
    const match = page.getByRole("button", { name: /^Mira Stone/ });
    await field.press("ArrowDown");
    await match.scrollIntoViewIfNeeded();
    const bounds = (await match.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThan((await field.boundingBox())!.y);
    await expect(field).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await page.screenshot({ path: testInfo.outputPath("invite-matches.png") });
    const list = page.getByLabel("People you share a Room with", { exact: true });
    const last = page.getByRole("button", { name: /^Miriam Bell/ });
    await last.scrollIntoViewIfNeeded();
    expect(await list.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath("invite-scrolled.png") });
    await last.tap();
    await expect(page.getByRole("button", { name: "Remove Miriam Bell" })).toBeVisible();
    await expect(send).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath("invite-selected.png") });
    await page.getByRole("button", { name: "Remove Miriam Bell" }).tap();
    await field.fill("unknown");
    await expect(send).toBeDisabled();
    await field.fill("someone@example.com");
    await expect(send).toBeEnabled();
    await field.fill("Mi");
    await expect(match).toBeVisible();
    await field.press("ArrowDown");
    await field.press("Enter");
    await expect(page.getByRole("button", { name: "Remove Mira Stone" })).toBeVisible();
    const sent = page.waitForRequest(request => request.url().endsWith("/v1/invites") && request.method() === "POST");
    await send.tap();
    expect((await sent).postDataJSON().invite).toEqual({ room_id: "7", invite_type: "room_invite", invitee_membership_id: 31 });
    await expect(page.getByText("Mira Stone", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("recent-invite.png") });
  });
}

test("mobile chat mention matches", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await roomFixtures(page);
  await page.route("**/v1/mentions?*", route => route.fulfill({ json: {
    room_id: 7, targets: ["Mira Stone", "Milo Wood", "Mina Park"].map((label, index) => ({
      id: `user:${index + 2}`, target_type: "user", target_id: String(index + 2),
      label, subtitle: "User", avatar_url: null, icon: null, href: null,
    })),
  } }));
  await page.goto("/app/rooms/7/chat");
  const field = page.getByRole("textbox", { name: "Message Lanterns" });
  await field.pressSequentially("@Mi");
  const match = page.getByRole("button", { name: "Mention Mira Stone, User" });
  await expect(match).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("chat-mentions.png") });
  await page.getByRole("button", { name: "Close mentions", exact: true }).tap();
  await expect(match).toBeHidden();
  await expect(field).toHaveValue("@Mi");
  await expect(field).toBeFocused();
  await field.press("Backspace");
  await expect(match).toBeVisible();
  await match.tap();
  await expect(field).toHaveValue("@Mira Stone ");
});

test("mobile Room settings group members and notification deliveries", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await roomFixtures(page);
  await page.route("**/v2/rooms/7/members", route => route.fulfill({ json: {
    members: ["Rowan", "Mira Stone"].map((display_username, index) => ({ id: index + 1, display_username })),
  } }));
  await page.route("**/v1/invites?*", route => route.fulfill({ json: { invites: [], permissions: {} } }));
  await page.route("**/v2/rooms/7/notification-deliveries", route => route.fulfill({ json: {
    items: ["sent", "skipped", "pending"].map((state, index) => ({
      id: index + 1, state, user_name: index === 1 ? "Mira Stone" : "Rowan",
      created_at: "2026-11-16T23:42:00Z", content_seen: index === 0,
      link_label: ["Mira Stone replied in Lanterns", "Rowan mentioned Mira Stone in Lanterns", "Mira Stone asked to join Lanterns"][index], link_path: `/app/entries/${41 + index}`,
      skip_reason: index === 1 ? "Notifications paused" : null,
    })),
  } }));
  await page.goto("/app/rooms/7/settings");
  const replyStyle = page.getByRole("button", { name: "Reply style" });
  await expect(replyStyle).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await replyStyle.evaluate(el => el.scrollIntoView({ block: "start" }));
  const first = (await page.getByRole("button", { name: "Delete Rowan" }).boundingBox())!;
  const second = (await page.getByRole("button", { name: "Delete Mira Stone" }).boundingBox())!;
  expect(first.height).toBeGreaterThanOrEqual(44);
  expect(second.y - first.y).toBe(48);
  await page.screenshot({ path: testInfo.outputPath("settings-members.png") });
  const heading = page.getByRole("heading", { name: "Notification deliveries" });
  await heading.evaluate(el => el.scrollIntoView({ block: "center" }));
  await expect(page.getByText("Notifications paused")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("settings-deliveries.png") });
});
