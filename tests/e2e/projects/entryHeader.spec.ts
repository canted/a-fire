import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/ui";
import type { ProjectDetail, ProjectEntry } from "../../../frontend/src/lib/api/projectEntries";

// Exercise production routes and persistence hooks without changing a shared database.
async function entryFixtures(page: Page, permissions = { can_edit: true, can_share: true }, automatedSharing = true, chronological: boolean | "adjacent" = false, sourceKind: "entry" | "chat" | "unavailable" = "entry", replyAudio: "none" | "audio" | "mixed" = "none") {
  await page.addInitScript(() => {
    localStorage.setItem("afire.preview.session", JSON.stringify({ accessToken: `eyJhbGciOiJub25lIn0.${btoa(JSON.stringify({ sub: 1, exp: 4102444800 }))}.fixture`, refreshToken: "fixture-refresh" }));
  });
  let entry: ProjectEntry = {
    id: 201, kind: "material", automated_creation: true, author: { id: 1, username: "Rowan" },
    created_at: "2026-10-12T09:30:00Z", updated_at: "2026-10-12T09:30:00Z",
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Leave room for another voice." }] }] },
    format: "mixed_media", format_data: {}, intent: "A quieter ending", question: "Where should the second voice enter?",
    ...permissions, lyrics: "", draft: false, status: "published", submissions: [{ id: 301, room_id: 7, room_name: "Music Workshop", reply_count: 0, automated_creation: automatedSharing }],
  };
  const project: ProjectDetail = {
    id: 42, name: "Room Score", description: "Studies for a changing performance score.",
    owner: entry.author, participants: [], pending_participants: [], rooms: [],  entries: [entry],
    updated_at: entry.updated_at, can_edit: true, can_add_material: true, viewer_participation: "owner",
  };
  const savedReply: ProjectEntry = {
    ...entry, id: 202, kind: "feedback", automated_creation: false,
    can_edit: false, can_share: false, submissions: [], intent: null, question: null,
    source_entry_id: 201, source_shared_entry_id: 301, source_reply_id: 401,
    source_room_id: 7, source_author_name: "Maya", source_available: sourceKind !== "unavailable", source_chat_message_id: sourceKind === "chat" ? 501 : null,
    content: { type: "doc", content: [...(replyAudio === "audio" ? [] : [{ type: "paragraph", content: [{ type: "text", text: "Keep the pause before the ending." }] }]), ...(replyAudio === "none" ? [] : [{ type: "audio", attrs: { audioAssetId: 11, nodeId: "reply-recording" } }])] },
  };
  const writes: unknown[] = [];
  let release: (() => void) | undefined;
  let held: Promise<void> | undefined;
  await page.route(url => url.pathname.startsWith("/api/"), async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    let body: unknown = /\/rooms\/\d+\/events$/.test(path) ? { events: [], nextCursor: null } : {};
    if (path === "/v1/projects/42/entries/201") {
      if (route.request().method() === "PATCH") {
        const patch = route.request().postDataJSON() as Partial<ProjectEntry> & { save?: boolean };
        writes.push(patch);
        await held;
        entry = { ...entry, ...patch, ...(patch.save ? { draft: false, status: "published" } : {}) };
        project.entries = [entry];
      }
      body = entry;
    } else if (path === "/v1/projects/42/entries") body = route.request().method() === "GET" ? { entries: new URL(route.request().url()).searchParams.get("entry_id") === "202" ? [savedReply] : chronological && !new URL(route.request().url()).searchParams.has("entry_id") ? chronological === "adjacent" ? [{ ...savedReply, id: 204, source_author_name: "Jon" }, savedReply, entry] : [savedReply, { ...entry, id: 203, intent: "Intervening work", question: null, automated_creation: false, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "An entry between the reply and its original." }] }] } }, entry] : [entry, savedReply], nextCursor: null } : entry;
    else if (path === "/v1/projects/42/entries/202/copies") body = { submissions: [], nextCursor: null };
    else if (path === "/v1/projects/42/entries/201/copies") body = { submissions: entry.submissions, nextCursor: null };
    else if (path === "/v1/projects/42/room-entries") body = { entries: [], nextCursor: null };
    else if (path === "/v1/projects/42") body = project;
    else if (path === "/v1/projects") body = { projects: [project] };
    else if (path === "/v1/projects/home") body = { today: "2026-11-08", recentRooms: [], recentProjects: [], recentEntries: [], rounds: [], contributions: [], totalRoomUnseenCount: 0 };
    else if (path === "/v1/memberships") body = { user: entry.author, memberships: [] };
    else if (path === "/v1/unseen/count") body = { total: 0, entries: 0, replies: 0 };
    else if (path === "/v1/notices") body = { items: [], nextCursor: null };
    await route.fulfill({ json: body });
  });
  return { writes, hold: () => { held = new Promise<void>(resolve => { release = resolve; }); }, release: () => { release?.(); held = undefined; } };
}

for (const width of [320, 390, 1280]) {
  test(`entry detail and completion control share the compact AppBar at ${width}px`, async ({ page }, testInfo) => {
    // The first edit route can trigger a cold Metro build of the rich editor.
    test.slow();
    await page.setViewportSize({ width, height: 844 });
    await entryFixtures(page);
    await page.goto("/app/projects/42/entries/201");
    const banner = page.getByRole("button", { name: "Back to project", exact: true }).locator("..");
    const edit = banner.getByRole("button", { name: "Edit", exact: true });
    const menu = banner.getByRole("button", { name: "Entry options" });
    await expect(edit).toBeVisible();
    const projectIcon = banner.getByTestId("object-identity-navigation").locator("svg");
    await expect(projectIcon).toBeVisible();
    const iconMarkup = await projectIcon.innerHTML();
    await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Entry options", exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Added by automation" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Read Maya's feedback", exact: true })).toBeVisible();
    await expect(page.getByText("Shared in", { exact: true })).toBeVisible();
    const roomChip = page.getByRole("button", { name: "Open shared entry in Music Workshop, shared by automation", exact: true });
    await expect(roomChip).toBeVisible();
    await expect(page.getByRole("button", { name: "Shared to Music Workshop, 0 replies" })).toHaveCount(0);
    const replyCard = page.locator("#entry-202");
    expect(await replyCard.evaluate(element => getComputedStyle(element).borderTopWidth)).toBe("1px");
    expect(await replyCard.boundingBox()).not.toBeNull();
    const replyText = await replyCard.getByRole("button").evaluate(element => {
      const body = element.querySelector('[dir="auto"]');
      return body ? getComputedStyle(body).fontSize : "";
    });
    expect(replyText).toBe("16px");
    const replyBox = (await replyCard.boundingBox())!;
    const chipBox = (await roomChip.boundingBox())!;
    expect(chipBox.y).toBeGreaterThanOrEqual(replyBox.y + replyBox.height);
    await expect(banner.getByRole("button", { name: "Project options" })).toHaveCount(0);
    await expect(page.getByRole("article", { name: "Entry", exact: true }).locator("footer")).toHaveCount(0);
    const detail = await edit.evaluate(element => {
      const toolbar = element.parentElement!.parentElement!.getBoundingClientRect();
      return { height: toolbar.height, width: toolbar.width, controlRightInset: toolbar.right - element.getBoundingClientRect().right };
    });
    expect(detail).toEqual({ height: 44, width: Math.min(width, 760), controlRightInset: 12 });
    expect((await menu.boundingBox())!.x + 30).toBeLessThan((await edit.boundingBox())!.x);
    await menu.click();
    await expect(page.getByRole("menuitem", { name: "Edit entry" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Share with a room" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Project settings" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath(`entry-detail-${width}.png`) });
    await edit.click();
    await expect(page).toHaveURL(/\/entries\/201\/edit$/);
    const done = page.getByRole("button", { name: "Done editing" });
    await expect(done).toBeEnabled();
    const editorIcon = done.locator("..").getByTestId("object-identity-navigation").locator("svg");
    await expect(editorIcon).toBeVisible();
    expect(await editorIcon.innerHTML()).toBe(iconMarkup);
    const completion = await done.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const toolbar = element.parentElement!.getBoundingClientRect();
      const extension = 7;
      const hit = (x: number) => element.contains(document.elementFromPoint(x, rect.top + rect.height / 2));
      const menu = element.parentElement!.querySelector('[aria-label="Entry options"]')!.getBoundingClientRect();
      return { visibleWidth: rect.width, visibleHeight: rect.height, targetWidth: rect.width + 2 * extension, targetHeight: rect.height + 2 * extension,
        paintedRightInset: toolbar.right - rect.right, topSpace: rect.top - toolbar.top, bottomSpace: toolbar.bottom - rect.bottom,
        leftHit: hit(rect.left - extension + 1), rightHit: hit(rect.right + extension - 1), gapToMenu: rect.left - extension - menu.right,
        targetInsideViewport: rect.left - extension >= 0 && rect.right + extension <= innerWidth };
    });
    expect(completion).toMatchObject({ visibleWidth: 30, visibleHeight: 30, targetWidth: 44, targetHeight: 44, paintedRightInset: 12, topSpace: 7, bottomSpace: 7, leftHit: true, rightHit: true, targetInsideViewport: true });
    expect(completion.gapToMenu).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Entry options" }).focus();
    await page.keyboard.press("Tab");
    await expect(done).toBeFocused();
    const focus = await done.evaluate(element => { const s = getComputedStyle(element); return { width: s.outlineWidth, offset: s.outlineOffset, color: s.outlineColor, visible: element.matches(":focus-visible"), token: s.getPropertyValue("--focus-outline") }; });
    expect(focus).toMatchObject({ visible: true });
    expect(parseFloat(focus.width), JSON.stringify(focus)).toBeGreaterThan(0);
    expect(parseFloat(focus.offset)).toBeGreaterThan(0);
    expect(focus.color).not.toBe("rgb(0, 0, 0)");
    await page.screenshot({ path: testInfo.outputPath(`entry-completion-focus-${width}.png`) });
    await testInfo.attach("entry header geometry", { body: JSON.stringify({ width, detail, completion, focus }, null, 2), contentType: "application/json" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await done.click();
    await expect(page).toHaveURL(/\/app\/projects\/42\/entries\/201$/, { timeout: 15_000 });
    await page.getByRole("button", { name: "Back to project", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/projects\/42$/);
    const overviewIcon = page.getByRole("button", { name: "Project options", exact: true }).locator("..").getByTestId("object-identity-navigation").locator("svg");
    await expect(overviewIcon).toBeVisible();
    expect(await overviewIcon.innerHTML()).toBe(iconMarkup);
  });
}

test("both transparent completion edges save, and pending saves disable repeat activation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const fixture = await entryFixtures(page);
  for (const side of ["left", "right"] as const) {
    await page.goto(side === "left" ? "/app/projects/42/entries/new" : "/app/projects/42/entries/201/edit");
    const done = page.getByRole("button", { name: "Done editing" });
    await expect(done).toBeEnabled();
    const rect = (await done.boundingBox())!;
    fixture.hold();
    await page.mouse.click(side === "left" ? rect.x - 6 : rect.x + rect.width + 6, rect.y + rect.height / 2);
    await expect(done).toBeDisabled();
    fixture.release();
    await expect(page).toHaveURL(/\/app\/projects\/42$/);
    await expect(page.getByRole("button", { name: "Project options" })).toBeVisible();
    await expect(page.getByText("Leave room for another voice.")).toBeVisible();
  }
  expect(fixture.writes.length).toBeGreaterThanOrEqual(2);
});

test("share-only entry keeps its own menu and omits edit controls", async ({ page }) => {
  await entryFixtures(page, { can_edit: false, can_share: true });
  await page.goto("/app/projects/42/entries/201");
  await page.getByRole("button", { name: "Entry options" }).click();
  await expect(page.getByRole("menuitem", { name: "Share with a room" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Edit entry" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Project options" })).toHaveCount(0);
});


test("empty lyrics render without raw View text in timeline and detail", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", message => {
    if (message.text().includes("Unexpected text node")) warnings.push(message.text());
  });
  await entryFixtures(page);
  for (const route of ["/app/projects/42", "/app/projects/42/entries/201"]) {
    await page.goto(route);
    await expect(page.getByText("Leave room for another voice.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Lyrics", exact: true })).toHaveCount(0);
    expect(warnings).toEqual([]);
  }
});


test("manual shares use compact Room chips without automation markers", async ({ page }) => {
  await entryFixtures(page, undefined, false);
  await page.goto("/app/projects/42/entries/201");
  const chip = page.getByRole("button", { name: "Open shared entry in Music Workshop", exact: true });
  await expect(chip).toBeVisible();
  await expect(chip.locator("svg")).toHaveCount(1);
  const icon = await chip.getByLabel("Music Workshop room", { exact: true }).boundingBox();
  expect(icon!.width).toBe(16);
  await chip.click();
  await expect(page).toHaveURL(/\/app\/entries\/301$/);
});

for (const width of [320, 1280]) {
  test(`Project shows saved reply cards, clickable footer, and Home back at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await entryFixtures(page);
    await page.goto("/app/projects/42");
    await expect(page.getByRole("button", { name: "Read Maya's feedback", exact: true })).toBeVisible();
    await expect(page.getByText("Shared in", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Shared to Music Workshop/ })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`project-saved-replies-${width}.png`) });
    const entry = page.locator("#entry-201");
    await entry.getByRole("button", { name: "Entry options", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "Share with a room", exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/app\/projects\/42$/);
    await page.keyboard.press("Escape");
    await entry.getByRole("button", { name: "Open entry", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/projects\/42\/entries\/201$/);
    await page.getByRole("button", { name: "Back to project", exact: true }).click();
    await page.getByRole("button", { name: "Back to home", exact: true }).click();
    await expect(page).toHaveURL(/\/app$/);
  });
}


test("Room chips deduplicate copies, combine automation, and load more Rooms inline", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await entryFixtures(page);
  const longName = "Field recordings and experimental scores from the winter workshop";
  await page.route(url => url.pathname.endsWith("/entries/201/copies"), async route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    await route.fulfill({ json: cursor ? {
      submissions: [{ id: 305, room_id: 9, room_name: "Print Studio", reply_count: 0 }], nextCursor: null,
    } : {
      submissions: [
        { id: 302, room_id: 7, room_name: "Music Workshop", reply_count: 0, automated_creation: false },
        { id: 301, room_id: 7, room_name: "Music Workshop", reply_count: 1, automated_creation: true },
        { id: 304, room_id: 8, room_name: longName, reply_count: 0, automated_creation: false },
      ], nextCursor: "older",
    } });
  });
  await page.goto("/app/projects/42/entries/201");
  const music = page.getByRole("button", { name: "Open shared entry in Music Workshop, shared by automation", exact: true });
  await expect(music).toHaveCount(1);
  const longChip = page.getByRole("button", { name: `Open shared entry in ${longName}`, exact: true });
  await expect(longChip).toBeVisible();
  const font = await music.getByText("Music Workshop", { exact: true }).evaluate(element => ({ family: getComputedStyle(element).fontFamily, size: getComputedStyle(element).fontSize }));
  expect(font.family).toContain("Lato");
  expect(font.size).toBe("12px");
  expect((await longChip.boundingBox())!.width).toBeLessThanOrEqual(296);
  const chipSurface = (await longChip.locator(":scope > div").boundingBox())!;
  expect(chipSurface.x).toBeGreaterThanOrEqual(12);
  expect(chipSurface.x + chipSurface.width).toBeLessThanOrEqual(308);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "More Rooms", exact: true }).click();
  await expect(page.getByRole("button", { name: "Open shared entry in Print Studio", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "More Rooms", exact: true })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Room copies" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("shared-room-chips.png") });
});

test("a failed Room-copy authorization does not retain stale Room chips", async ({ page }) => {
  await entryFixtures(page);
  await page.route(url => url.pathname.endsWith("/entries/201/copies"), route => route.fulfill({ status: 403, json: { message: "Room access changed" } }));
  await page.goto("/app/projects/42/entries/201");
  await expect(page.getByRole("button", { name: "Retry shared Rooms", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Open shared entry in/ })).toHaveCount(0);
});

for (const width of [320, 1280]) {
  test(`Project chronological overview leaves unrelated intervening work unconnected at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await entryFixtures(page, undefined, true, true);
    await page.goto("/app/projects/42");
    const saved = page.locator("#entry-202");
    const intervening = page.locator("#entry-203");
    const source = page.locator("#entry-201");
    await expect(saved).toBeVisible();
    const boxes = await Promise.all([saved, intervening, source].map(item => item.boundingBox()));
    expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
    expect(boxes[1]!.y).toBeLessThan(boxes[2]!.y);
    await expect(page.locator('[data-testid^="timeline-connection-"]:visible')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`chronological-project-${width}.png`) });
    await source.getByRole("button", { name: "Open entry", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app\/projects\/42\/entries\/201$/);
    await expect(page.getByRole("button", { name: "Read Maya's feedback", exact: true })).toBeVisible();
    expect((await page.locator("#entry-202:visible").boundingBox())!.y).toBeGreaterThan((await page.locator("#entry-201:visible").boundingBox())!.y);
    await expect(page.locator('[data-testid^="timeline-connection-"]:visible')).toHaveCount(0);
  });
}

test("saved Project replies use document body typography and retain two-line truncation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await entryFixtures(page);
  await page.goto("/app/projects/42");
  const savedBody = page.locator("#entry-202").getByText(/Keep the pause before the ending/);
  const documentBody = page.locator("#entry-201").getByText("Leave room for another voice.", { exact: true });
  await expect(savedBody).toBeVisible();
  const typography = (element: Element) => {
    const style = getComputedStyle(element);
    return { size: style.fontSize, lineHeight: style.lineHeight, font: style.fontFamily };
  };
  expect(await savedBody.evaluate(typography)).toEqual(await documentBody.evaluate(typography));
  expect(await savedBody.evaluate(element => getComputedStyle(element).webkitLineClamp)).toBe("2");
});

for (const sourceKind of ["entry", "chat", "unavailable"] as const) {
  test(`saved reply opens its Project detail with a direct original discussion action (${sourceKind})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await entryFixtures(page, undefined, true, false, sourceKind);
    await page.goto("/app/projects/42");
    await page.getByRole("button", { name: "Read Maya's feedback", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/projects\/42\/entries\/202$/);
    await expect(page.getByText("Keep the pause before the ending.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Source", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Source entry", exact: true })).toHaveCount(0);
    const original = page.getByRole("button", { name: "Original discussion", exact: true });
    if (sourceKind === "unavailable") {
      await expect(original).toHaveCount(0);
      await expect(page.getByText("Original discussion unavailable.", { exact: true })).toBeVisible();
    } else {
      await expect(original).toBeVisible();
      await expect(original).not.toHaveAttribute("aria-expanded");
      await original.click();
      await expect(page).toHaveURL(sourceKind === "chat" ? /\/app\/rooms\/7\/chat#chat-501$/ : /\/app\/entries\/301#reply-401$/);
    }
  });
}

for (const width of [320, 1280]) {
  test(`Project reply chain uses only the original centered vertical connectors at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await entryFixtures(page, undefined, true, "adjacent");
    await page.goto("/app/projects/42");
    await expect(page.locator("#entry-204")).toBeVisible();
    await expect(page.locator('[data-testid^="timeline-connection-"]:visible')).toHaveCount(2);
    for (const id of [202, 201]) {
      const connector = page.getByTestId(`timeline-connection-${id}`);
      const geometry = await connector.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const parent = element.parentElement!.getBoundingClientRect();
        return { center: rect.x + rect.width / 2, parentCenter: parent.x + parent.width / 2, width: rect.width, height: rect.height, end: rect.bottom, cardTop: parent.top };
      });
      expect(geometry.center).toBeCloseTo(geometry.parentCenter, 0);
      expect(geometry.width).toBe(2);
      expect(geometry.height).toBe(24);
      expect(geometry.end).toBeCloseTo(geometry.cardTop, 0);
    }
    await expect(page.getByTestId("timeline-connection-204")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`centered-reply-connectors-${width}.png`) });
  });
}

for (const savedReply of [true, false]) {
  test(`Project card transition captures only the ${savedReply ? "saved reply" : "entry"} card`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      const snapshots: unknown[] = [];
      (window as any).__entryTransitionSnapshots = snapshots;
      const original = document.startViewTransition?.bind(document);
      if (!original) return;
      const capture = () => {
        const target = document.querySelector('[data-entry-transition]');
        return { id: target?.id, pageShell: target?.hasAttribute('data-entry-page'), header: Boolean(target?.querySelector('header')), otherCards: target?.querySelectorAll('[id^="entry-"]').length ?? 0, sharedRooms: target?.textContent?.includes('Shared in') ?? false };
      };
      document.startViewTransition = ((update: () => Promise<void>) => {
        const before = capture();
        return original(async () => { await update(); snapshots.push({ before, after: capture() }); });
      }) as typeof document.startViewTransition;
    });
    await entryFixtures(page);
    await page.goto('/app/projects/42');
    await expect(page.locator('#entry-201')).toBeVisible();
    const overviewColor = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    const id = savedReply ? 202 : 201;
    await page.locator(`#entry-${id}`).getByRole('button', { name: savedReply ? "Read Maya's feedback" : 'Open entry', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/app/projects/42/entries/${id}$`));
    await expect.poll(() => page.evaluate(() => (window as any).__entryTransitionSnapshots.length)).toBe(1);
    const snapshots = await page.evaluate(() => (window as any).__entryTransitionSnapshots);
    for (const snapshot of [snapshots[0].before, snapshots[0].after]) {
      expect(snapshot).toEqual({ id: `entry-${id}`, pageShell: false, header: false, otherCards: 0, sharedRooms: false });
    }
    if (savedReply) {
      await expect(page.getByRole('button', { name: 'Project options', exact: true })).toBeVisible();
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe(overviewColor);
      await page.getByRole('button', { name: 'Back to project', exact: true }).click();
      await expect(page).toHaveURL(/\/app\/projects\/42$/);
      await expect.poll(() => page.evaluate(() => (window as any).__entryTransitionSnapshots.length)).toBe(2);
      const returning = await page.evaluate(() => (window as any).__entryTransitionSnapshots[1]);
      expect(returning.before.id).toBe('entry-202');
      expect(returning.after.id).toBe('entry-202');
    }
  });
}

test('saved Project replies have one 4px card inset without an extra preview inset', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await entryFixtures(page);
  await page.goto('/app/projects/42');
  const card = page.locator('#entry-202');
  await expect(card).toBeVisible();
  const frame = await card.evaluate(element => {
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    const stripe = element.querySelector('[aria-label="Maya avatar"]')!.getBoundingClientRect();
    return { padding: style.padding, radius: style.borderRadius, stripeInset: stripe.x - bounds.x };
  });
  expect(frame).toEqual({ padding: '4px', radius: '20px', stripeInset: 4 });
});

for (const width of [390, 1280]) {
  for (const kind of ['audio', 'mixed'] as const) {
    test(`saved Project ${kind} reply uses the inline chip and shared player at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 950 });
      await entryFixtures(page, undefined, true, false, 'entry', kind);
      const spectrum = { version: 3, status: 'ready', peaks: [0.2, 0.8, 0.6, 0.3], bands: [[1,0,0],[0,1,0],[0,0,1],[1,1,0]] };
      await page.route(url => url.pathname === '/api/v1/audio-assets/11', route => route.fulfill({ json: { id: 11, title: 'Saved voice reply', processing_status: 'ready', duration_ms: 52000, playback_url: '/api/v1/audio-assets/11/download', download_url: '/api/v1/audio-assets/11/download', source_type: 'Reply', source_id: 401, parent_entry_id: 301, room_id: 7, spectrum } }));
      await page.route(url => url.pathname === '/api/v1/audio-assets/11/spectrum', route => route.fulfill({ json: spectrum }));
      await page.route(url => url.pathname === '/api/v1/audio-assets/11/download', route => route.fulfill({ path: fileURLToPath(new URL('../fixtures/assets/spunky.mp3', import.meta.url)), contentType: 'audio/mpeg' }));
      await page.goto('/app/projects/42');
      const card = page.locator('#entry-202');
      const chip = card.getByTestId('saved-reply-audio-chip').locator('..');
      await expect(chip).toBeEnabled();
      const dimensions = await card.getByTestId('saved-reply-chip-play').evaluate(element => {
        const icon = element.getBoundingClientRect();
        const button = element.closest('button')!.getBoundingClientRect();
        return { diameter: icon.height, top: icon.y - button.y, left: icon.x - button.x, chipHeight: button.height };
      });
      expect(dimensions).toEqual({ diameter: 16, top: 4, left: 4, chipHeight: 24 });
      expect((await card.getByTestId('saved-reply-inline-preview').boundingBox())!.height).toBe(48);
      expect(await card.getByText('Maya', { exact: true }).evaluate(element => getComputedStyle(element).fontSize)).toBe('18px');
      if (kind === 'mixed') expect(await card.getByText('Keep', { exact: true }).evaluate(element => getComputedStyle(element).fontSize)).toBe('16px');
      expect(await card.getByTestId('saved-reply-audio-chip').getByText('0:52', { exact: true }).evaluate(element => getComputedStyle(element).fontSize)).toBe('12px');
      await chip.click();
      await expect(page).toHaveURL(/\/app\/projects\/42$/);
      await expect(page.getByRole('button', { name: 'Now playing: Saved voice reply. Open media viewer', exact: true })).toBeVisible();
      await expect(card.getByRole('button', { name: 'Pause audio reply from Maya', exact: true })).toBeVisible();
      await chip.click();
      await expect(card.getByRole('button', { name: 'Play audio reply from Maya', exact: true })).toBeVisible();
      await card.getByRole('button', { name: 'Open saved reply from Maya', exact: true }).click({ position: { x: 4, y: 24 } });
      await expect(page).toHaveURL(/\/app\/projects\/42\/entries\/202$/);
      await expect(page.getByRole('button', { name: 'Original discussion', exact: true })).toBeVisible();
    });
  }
}
