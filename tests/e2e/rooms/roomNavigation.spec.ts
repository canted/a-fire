import { observeAudioPlayback, audioPlayback } from "../fixtures/audioPlayback";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures/ui";

// Production routes and hooks with viewer-scoped API fixtures; no shared database mutations.
import { roomFixtures } from "./roomFixtures";

test.setTimeout(30_000);

for (const width of [1280, 390, 320]) {
  test(`Room controls and shared shelf geometry at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await roomFixtures(page);
    await page.goto("/app/rooms/7/chat");
    const identity = page.getByRole("button", { name: "Open Room details", exact: true });
    await expect(identity).toBeVisible();
    const header = identity.locator("..");
    // The loading preview uses the same header contract; wait for the live
    // control, then re-resolve geometry if that preview was replaced.
    await expect(identity).toBeEnabled();
    await expect.poll(() => header.boundingBox()).toMatchObject({ height: 64, width: Math.min(width, 760) });
    await expect.poll(async () => (await identity.boundingBox())?.height).toBe(44);
    for (const button of await header.getByRole("button").all()) await expect(button).toBeInViewport({ ratio: 1 });
    const editor = page.getByRole("textbox", { name: "Message Lanterns" });
    await editor.fill("Keep this Room sketch");
    await identity.click();
    await expect(page.getByRole("button", { name: "Great Hall", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Gathering", exact: true })).toBeVisible();
    const side = page.getByRole("button", { name: "Enter Small Hours", exact: true });
    const measure = (element: Element) => {
      const style = getComputedStyle(element);
      const name = element.querySelector('[dir="auto"]')!;
      const nameStyle = getComputedStyle(name);
      return { height: Math.round(element.getBoundingClientRect().height * 100) / 100, font: nameStyle.fontFamily, size: nameStyle.fontSize, weight: nameStyle.fontWeight, padding: style.padding, gap: style.gap, radius: style.borderRadius };
    };
    await expect(side).toBeVisible();
    const details = await side.evaluate(measure);
    await page.getByRole("button", { name: "Close Room details", exact: true }).click();
    const trigger = page.getByRole("button", { name: "Open Side Rooms shelf", exact: true });
    await trigger.click();
    const shelf = page.getByLabel("Lanterns side rooms", { exact: true });
    await expect(shelf).toBeVisible();
    expect(await shelf.getByRole("button", { name: "Enter Small Hours", exact: true }).evaluate(measure)).toEqual(details);
    await expect(shelf.getByRole("heading", { name: "Members" })).toHaveCount(0);
    const unavailable = shelf.getByRole("button", { name: /Requested Private study/ });
    await expect(unavailable).toBeDisabled();
    await unavailable.dispatchEvent("click");
    await expect(page).toHaveURL(/\/7\/chat$/);
    await page.screenshot({ path: testInfo.outputPath(`shelf-${width}.png`) });
    await page.keyboard.press("Escape");
    await expect(shelf).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(editor).toHaveValue("Keep this Room sketch");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("parent, child, Home and interrupted navigation preserve browser history", async ({ page }, testInfo) => {
  test.setTimeout(30_000);
  await roomFixtures(page);
  await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Open Side Rooms shelf", exact: true }).click();
  await page.getByRole("button", { name: "Enter Small Hours", exact: true }).click();
  await expect(page).toHaveURL(/\/rooms\/8$/);
  await expect(page.getByRole("heading", { name: "Small Hours", exact: true })).toBeVisible();
  await page.goBack(); await expect(page).toHaveURL(/\/7\/chat$/);
  await page.goForward(); await expect(page).toHaveURL(/\/rooms\/8$/);
  const up = page.getByRole("button", { name: "Step out to parent Room", exact: true });
  await up.evaluate(element => { (element as HTMLElement).click(); (element as HTMLElement).click(); });
  await expect(page).toHaveURL(/\/rooms\/2$/);
  await expect(page.getByRole("heading", { name: "Great Hall", exact: true })).toBeVisible();
  await up.click();
  await expect(page).toHaveURL(/\/rooms\/1$/);
  await page.getByRole("button", { name: "Back to home", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
  // Ancestor navigation dismisses the child stack; browser Back retains the origin.
  await page.goBack(); await expect(page).toHaveURL(/\/7\/chat$/);
  await page.goForward(); await expect(page).toHaveURL(/\/app$/);
  await page.screenshot({ path: testInfo.outputPath("history-return.png") });
});

test("reduced motion and unsupported View Transitions navigate safely", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => { Object.defineProperty(document, "startViewTransition", { value: undefined }); });
  await roomFixtures(page); await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Step out to parent Room", exact: true }).click();
  await expect(page).toHaveURL(/\/rooms\/2$/);
  await expect(page.getByRole("heading", { name: "Great Hall", exact: true })).toBeVisible();
});

test("Room changes keep composer drafts scoped to their originating Room", async ({ page }) => {
  await roomFixtures(page); await page.goto("/app/rooms/7/chat");
  await page.getByRole("textbox", { name: "Message Lanterns" }).fill("A draft for Lanterns");
  await page.getByRole("button", { name: "Open Side Rooms shelf", exact: true }).click();
  await page.getByRole("button", { name: "Enter Small Hours", exact: true }).click();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Message Small Hours" })).toHaveValue("");
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Message Lanterns" })).toHaveValue("A draft for Lanterns");
});

test("persistent audio and chat reading position survive parent, Home and history", async ({ page }) => {
  await observeAudioPlayback(page);
  await roomFixtures(page, true); await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Play audio", exact: true }).click();
  const position = async () => (await audioPlayback(page)).position;
  await expect.poll(position).toBeGreaterThan(0);
  const initialTime = await position();
  const history = page.getByLabel("Lanterns chat messages");
  await history.hover(); await page.mouse.wheel(0, -160);
  await page.waitForTimeout(350); // Reading-anchor persistence is deliberately debounced.
  const originalPosition = await history.evaluate(element => element.scrollTop);
  await page.getByRole("button", { name: "Open Side Rooms shelf" }).click();
  await page.getByRole("button", { name: "Enter Small Hours" }).click();
  await expect(page).toHaveURL(/\/rooms\/8$/);
  await page.getByRole("button", { name: "Step out to parent Room" }).click();
  await page.getByRole("button", { name: "Step out to parent Room" }).click();
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/app$/);
  expect(await audioPlayback(page)).toMatchObject({ paused: false, players: 1 });
  await expect.poll(position).toBeGreaterThan(initialTime);
  await page.goBack();
  await expect(page).toHaveURL(/\/7\/chat$/);
  await expect.poll(() => history.evaluate((element, position) => Math.abs(element.scrollTop - position), originalPosition)).toBeLessThan(3);
  expect(await audioPlayback(page)).toMatchObject({ paused: false, players: 1 });
});

test("Room transition snapshots move diagonally and Home returns diagonally", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const original = document.startViewTransition.bind(document);
    const samples: Array<{ direction?: string; old: string; incoming: string }> = [];
    (window as unknown as { roomMotion: typeof samples }).roomMotion = samples;
    document.startViewTransition = update => {
      const direction = document.documentElement.dataset.roomDetailsTransition;
      const transition = original(update);
      void transition.ready.then(() => {
        let count = 0;
        const record = () => {
          samples.push({ direction, old: getComputedStyle(document.documentElement, "::view-transition-old(root)").transform, incoming: getComputedStyle(document.documentElement, "::view-transition-new(root)").transform });
          if (++count < 15) requestAnimationFrame(record);
        };
        requestAnimationFrame(record);
      });
      return transition;
    };
  });
  await roomFixtures(page); await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Open Side Rooms shelf", exact: true }).click();
  await page.getByRole("button", { name: "Enter Small Hours", exact: true }).click();
  await expect(page).toHaveURL(/\/rooms\/8$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
  await page.getByRole("button", { name: "Step out to parent Room" }).click();
  await expect(page).toHaveURL(/\/rooms\/2$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
  await page.getByRole("button", { name: "Step out to parent Room" }).click();
  await expect(page).toHaveURL(/\/rooms\/1$/);
  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
  const samples = await page.evaluate(() => (window as unknown as { roomMotion: Array<{ direction?: string; old: string; incoming: string }> }).roomMotion);
  const matrix = (value: string) => value.startsWith("matrix(") ? value.slice(7, -1).split(",").map(Number) : [];
  expect(samples.some(sample => sample.direction === "deeper" && matrix(sample.old)[4] < 0 && matrix(sample.old)[5] < 0 && matrix(sample.incoming)[4] > 0 && matrix(sample.incoming)[5] > 0)).toBe(true);
  expect(samples.some(sample => sample.direction === "shallower" && matrix(sample.old)[4] > 0 && matrix(sample.old)[5] > 0 && matrix(sample.incoming)[4] < 0 && matrix(sample.incoming)[5] < 0)).toBe(true);
  expect(samples.some(sample => sample.direction === "home" && matrix(sample.incoming)[4] < 0 && matrix(sample.incoming)[5] < 0)).toBe(true);
  await testInfo.attach("Room motion transforms", { body: JSON.stringify(samples, null, 2), contentType: "application/json" });
});


test("breadcrumb links wrap long identities without overflow and navigate ancestors", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await roomFixtures(page);
  const name = "GatheringWithAnExceptionallyLongUnbrokenIdentity";
  await page.route("**/api/v2/rooms/1", route => route.fulfill({ json: { id: 1, name, parent: null, access: { kind: "member" } } }));
  await page.route("**/api/v2/rooms/2", route => route.fulfill({ json: { id: 2, name: "The Great Hall where everyone gathers around the fire", parent: { id: 1, name }, access: { kind: "member" } } }));
  await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Open Room details" }).click();
  const root = page.getByRole("button", { name, exact: true });
  await expect(root).toBeVisible();
  expect(await root.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await root.click();
  await expect(page).toHaveURL(/\/rooms\/1$/);
});

test("a long side-room list stays compact and scrollable without overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await roomFixtures(page);
  await page.route("**/api/v2/rooms/7/adjacent-rooms", route => route.fulfill({ json: { can_create: true, adjacent_rooms: Array.from({ length: 20 }, (_, index) => ({ id: 100 + index, name: `A long side room identity for quiet reading ${index + 1}`, porosity: "masked", porosity_label: "Visit only", member_count: 2, viewer_state: "member", actions: { enter: true } })) } }));
  await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Open Side Rooms shelf", exact: true }).click();
  const shelf = page.getByLabel("Lanterns side rooms", { exact: true });
  await expect(shelf).toBeVisible();
  await expect.poll(async () => (await shelf.boundingBox())!.y).toBeGreaterThanOrEqual(64);
  const bounds = (await shelf.boundingBox())!;
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(480);
  const last = shelf.getByRole("button", { name: /reading 20$/ });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});


async function panelSamples(page: Page, action: string, shelf = false) {
  const trigger = page.getByRole("button", { name: action, exact: true });
  await expect(trigger).toBeVisible();
  // Native DOM click below preserves the first animation frame, but unlike a
  // Playwright click it does not wait for Room loading to enable the control.
  await expect(trigger).toBeEnabled();
  return page.evaluate(async ({ action, shelf }) => {
    const trigger = document.querySelector<HTMLElement>(`[aria-label="${action}"]`)!;
    const values: Array<{ at: number; y: number; x: number; scale: number; height: number; width: number; content: string }> = [];
    const opening = action.startsWith("Open");
    let settledFrames = 0;
    trigger.click();
    const started = performance.now();
    // Stop when the animation has actually settled, rather than sleeping past
    // it or sampling an unfinished opening as the start of the closing motion.
    while (performance.now() - started < 2_000) {
      let element: Element | null = shelf
        ? document.querySelector('[aria-label="Lanterns side rooms"]')
        : [...document.querySelectorAll('[role="heading"]')].find(node => node.textContent === "Members") ?? null;
      while (element) {
        const style = getComputedStyle(element);
        if ((element as HTMLElement).style.transform.includes("translateY")) {
          const matrix = new DOMMatrixReadOnly(style.transform), box = element.getBoundingClientRect();
          values.push({ at: performance.now(), y: matrix.m42, x: matrix.m41, scale: matrix.m11, height: box.height, width: box.width, content: element.textContent ?? "" });
          settledFrames = opening && matrix.m42 === 0 && Number(style.opacity) === 1 && box.height > 0 ? settledFrames + 1 : 0;
          break;
        }
        element = element.parentElement;
      }
      if ((!opening && !element) || settledFrames >= 2) return values;
      await new Promise(requestAnimationFrame);
    }
    throw new Error(`Panel did not finish ${action} within 2 seconds`);
  }, { action, shelf });
}

test("details animate down after navigation and retain content while closing", async ({ page }, testInfo) => {
  await roomFixtures(page);
  await page.goto("/app/rooms/7/chat");
  await page.getByRole("button", { name: "Open Side Rooms shelf" }).click();
  await page.getByRole("button", { name: "Enter Small Hours" }).click();
  await expect(page).toHaveURL(/\/rooms\/8$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
  const opening = await panelSamples(page, "Open Room details");
  expect(opening.some(value => value.y < -1 && value.y > -value.height)).toBe(true);
  expect(opening.at(-1)!.y).toBe(0);
  const closing = await panelSamples(page, "Close Room details");
  expect(closing.some(value => value.y < -1 && value.y > -value.height && value.content.includes("Members"))).toBe(true);
  await expect(page.getByRole("heading", { name: "Members", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open Room details" })).toBeFocused();
  await page.getByRole("button", { name: "Open Room details" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Members", exact: true })).toHaveCount(0);
  await testInfo.attach("retained panel motion", { body: JSON.stringify({ opening, closing }), contentType: "application/json" });
});

for (const reduced of [false, true]) {
  test(`Home and top-level Room motion, reduced=${reduced}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await page.addInitScript(() => {
      const start = document.startViewTransition.bind(document);
      (window as unknown as { routeMotion: unknown[] }).routeMotion = [];
      document.startViewTransition = update => {
        const direction = document.documentElement.dataset.roomDetailsTransition;
        const transition = start(update);
        void transition.ready.then(() => {
          let count = 0;
          const record = () => {
            (window as unknown as { routeMotion: unknown[] }).routeMotion.push({ direction, old: getComputedStyle(document.documentElement, "::view-transition-old(root)").transform, incoming: getComputedStyle(document.documentElement, "::view-transition-new(root)").transform });
            if (++count < 15) requestAnimationFrame(record);
          };
          requestAnimationFrame(record);
        });
        return transition;
      };
    });
    await roomFixtures(page);
    await page.route(url => url.pathname === "/api/v1/projects/home", route => route.fulfill({ json: { today: "2026-10-12", rounds: [], recentRooms: [{ id: 1, name: "Gathering", avatarUrl: null, unseenCount: 0 }], totalRoomUnseenCount: 0, recentProjects: [], recentEntries: [], contributions: [] } }));
    await page.goto("/app");
    await page.getByRole("button", { name: "Gathering", exact: true }).click();
    await expect(page).toHaveURL(/\/rooms\/1$/);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
    const opening = await panelSamples(page, "Open Room details");
    if (reduced) expect(opening.every(value => value.y === 0)).toBe(true);
    else expect(opening.some(value => value.y < 0)).toBe(true);
    await panelSamples(page, "Close Room details");
    await page.getByRole("button", { name: "Back to home" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.roomDetailsTransition)).toBeUndefined();
    const samples = await page.evaluate(() => (window as unknown as { routeMotion: Array<{ direction: string; old: string; incoming: string }> }).routeMotion);
    const matrix = (value: string) => value.startsWith("matrix(") ? value.slice(7, -1).split(",").map(Number) : [];
    if (reduced) expect(samples).toEqual([]);
    else {
      expect(samples.some(s => s.direction === "from-home" && matrix(s.old)[4] < 0 && matrix(s.old)[5] < 0 && matrix(s.incoming)[4] > 0 && matrix(s.incoming)[5] > 0)).toBe(true);
      expect(samples.some(s => s.direction === "home" && matrix(s.old)[4] > 0 && matrix(s.old)[5] > 0 && matrix(s.incoming)[4] < 0 && matrix(s.incoming)[5] < 0)).toBe(true);
    }
    await testInfo.attach("Home-Room actual motion samples", { body: JSON.stringify(samples, null, 2), contentType: "application/json" });
  });
}

test("shelf launcher waits for its Room side list without using stale eligibility", async ({ page }) => {
  await roomFixtures(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname === "/api/v2/rooms/7/adjacent-rooms", async route => {
    await held;
    await route.fulfill({ json: { can_create: true, adjacent_rooms: [{ id: 8, name: "Small Hours", actions: { enter: true } }] } });
  });
  await page.goto("/app/rooms/7/chat");
  await expect(page.getByRole("button", { name: "Open Room details" })).toBeVisible();
  const trigger = page.getByRole("button", { name: "Open Side Rooms shelf" });
  await expect(trigger).toHaveCount(0);
  release(); await expect(trigger).toBeVisible();
  let releaseNext!: () => void;
  const nextHeld = new Promise<void>(resolve => { releaseNext = resolve; });
  await page.route(url => url.pathname === "/api/v2/rooms/8/adjacent-rooms", async route => {
    await nextHeld; await route.fulfill({ json: { can_create: true, adjacent_rooms: [] } });
  });
  await trigger.click();
  await page.getByRole("button", { name: "Enter Small Hours" }).click();
  await expect(page).toHaveURL(/\/rooms\/8$/);
  await expect(trigger).toHaveCount(0);
  releaseNext(); await expect(trigger).toHaveCount(0);
  await page.goBack(); await expect(page).toHaveURL(/\/7\/chat$/);
  await expect(trigger).toBeVisible();
});

for (const reduced of [false, true]) {
  test(`compact shelf retains vertical motion and focus, reduced=${reduced}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: reduced ? "reduce" : "no-preference" });
    await roomFixtures(page); await page.goto("/app/rooms/7/chat");
    await expect(page.getByRole("button", { name: "Open Side Rooms shelf" })).toBeVisible();
    const opening = await panelSamples(page, "Open Side Rooms shelf", true);
    expect(opening.length).toBeGreaterThan(0);
    if (reduced) expect(opening.every(value => value.y === 0)).toBe(true);
    else expect(opening.some(value => value.y < -1 && value.y > -value.height)).toBe(true);
    expect(opening.at(-1)!.y).toBe(0);
    const closing = await panelSamples(page, "Close Side Rooms shelf", true);
    if (!reduced) expect(closing.some(value => value.y < -1 && value.content.includes("Small Hours"))).toBe(true);
    for (const value of [...opening, ...closing]) { expect(value.x).toBe(0); expect(value.scale).toBe(1); }
    await expect(page.getByLabel("Lanterns side rooms", { exact: true })).toHaveCount(0);
    const trigger = page.getByRole("button", { name: "Open Side Rooms shelf" });
    await expect(trigger).toBeFocused();
    await trigger.click(); await page.keyboard.press("Escape");
    await expect(page.getByLabel("Lanterns side rooms", { exact: true })).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await testInfo.attach("shelf frame samples", { body: JSON.stringify({ opening, closing }), contentType: "application/json" });
  });
}

test("details closing decelerates and supports interruption without stale unmount", async ({ page }, testInfo) => {
  await roomFixtures(page); await page.goto("/app/rooms/7/chat");
  await panelSamples(page, "Open Room details");
  const samples = await panelSamples(page, "Close Room details");
  await testInfo.attach("details exit frame samples", { body: JSON.stringify(samples), contentType: "application/json" });
  const moving = samples.filter(value => value.y < 0);
  expect(moving.length).toBeGreaterThan(2);
  const speed = (first: typeof moving[number], second: typeof moving[number]) =>
    (first.y - second.y) / (second.at - first.at);
  expect(speed(moving[0], moving[1])).toBeGreaterThan(speed(moving.at(-2)!, moving.at(-1)!));
  await page.getByRole("button", { name: "Open Room details" }).click();
  await page.getByRole("button", { name: "Close Room details" }).evaluate(element => (element as HTMLElement).click());
  await page.getByRole("button", { name: "Open Room details" }).evaluate(element => (element as HTMLElement).click());
  await expect(page.getByRole("heading", { name: "Members", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Members", exact: true })).toHaveCount(0);
});

for (const width of [390, 1280]) {
  test(`Room home buttons float without a background strip at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await roomFixtures(page);
    await page.goto('/app/rooms/7');
    await expect(page.getByRole('button', { name: 'Chat', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add entry', exact: true })).toBeVisible();
    const floating = page.locator('[data-bottom-actions]');
    await expect(floating).toBeVisible();
    expect(await page.locator('#viewport-toolbar').locator('..').evaluate(element => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, position: style.position };
    })).toEqual({ background: 'rgba(0, 0, 0, 0)', position: 'absolute' });
    expect(await floating.locator(':scope > div').evaluateAll(elements => elements.every(element => getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)'))).toBe(true);
    await page.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Message Lanterns' })).toBeVisible();
    await expect(page.locator('[data-bottom-actions]:visible')).toHaveCount(0);
  });
}

test('Room feedback entry audio contrasts with cream while reply audio stays gray', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await roomFixtures(page, true);
  const content = { type: 'doc', content: [{ type: 'audio', attrs: { audioAssetId: 11 } }] };
  await page.route(url => url.pathname === '/api/v1/entries/301', route => route.fulfill({ json: {
    entry: { id: 301, status: 'published', room_id: 7, room: { id: 7, name: 'Lanterns' }, user: { id: 2, username: 'Mira' }, content, format: 'mixed_media', format_data: {}, viewer_access: { kind: 'member', can_write: true, can_reply: true } },
    replies: { data: [{ id: 401, status: 'published', created_at: '2026-11-10T12:00:00Z', user: { id: 3, username: 'Jagger' }, content }], pagination: { page: 1, per_page: 50, next_page: null } },
  } }));
  await page.goto('/app/entries/301');
  const play = page.getByRole('button', { name: 'Play audio', exact: true });
  await expect(play).toHaveCount(2);
  const backgrounds = await Promise.all([0, 1].map(index => play.nth(index).locator('..').locator('..').evaluate(element => getComputedStyle(element).backgroundColor)));
  expect(backgrounds).toEqual(['rgb(255, 255, 255)', 'rgb(238, 238, 238)']);
});

test('Wall text entries use 6px padding, media 4px and statements 8px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await roomFixtures(page, true);
  await page.route(url => url.pathname === '/api/v1/rooms/7/home', route => route.fulfill({ json: {
    roomId: '7', viewer_access: { kind: 'member', can_write: true, can_reply: true, entry_history: 'all' },
    members: [
      { membershipId: '1', userId: '1', username: 'Rowan', latestEntry: { id: '301', createdAt: '2026-11-10', format: 'mixed_media', formatData: { title: 'Audio work' }, room_statement: 'Listen to the pause and keep listening as the sound fades. This longer statement should continue beyond four lines so the preview clearly indicates that there is more to read.', content: { type: 'doc', content: [{ type: 'audio', attrs: { audioAssetId: 11 } }] } } },
      { membershipId: '2', userId: '2', username: 'Mira', latestEntry: { id: '302', createdAt: '2026-11-10', format: 'mixed_media', formatData: { title: 'Text work' }, room_statement: 'Keep this open.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] } } },
    ],
  } }));
  await page.goto('/app/rooms/7');
  for (const name of ['Audio work', 'Text work']) {
    const menu = page.getByRole('button', { name: `Actions for ${name}`, exact: true });
    await expect(menu).toHaveCount(name === 'Audio work' ? 1 : 0);
    if (name === 'Audio work') {
      const frame = menu.locator('..').locator('..').locator('..');
      expect(await frame.locator(':scope > div').first().evaluate(element => getComputedStyle(element).padding)).toBe('4px');
    }
  }
  expect(await page.getByText('Text work', { exact: true }).evaluate(element => {
    let parent = element.parentElement;
    while (parent && getComputedStyle(parent).padding === '0px') parent = parent.parentElement;
    return parent ? getComputedStyle(parent).padding : null;
  })).toBe('6px');
  for (const text of ['Text work', 'A quiet ending.']) {
    await expect(page.getByText(text, { exact: true })).toHaveCSS('font-size', text === 'Text work' ? '14px' : '13.5px');
    await expect(page.getByText(text, { exact: true })).toHaveCSS('line-height', '18px');
  }
  const statement = page.getByRole('button', { name: "Read Rowan's statement", exact: true });
  await expect(statement.locator('span').first()).toHaveCSS('max-height', '80px');
  await expect(statement.locator('span').first()).toHaveCSS('display', 'flow-root');
  await expect(statement.locator('span').first()).toContainText(/…$/);
  expect(await statement.locator('span').first().evaluate(element => {
    const copy = element.lastElementChild!;
    const range = document.createRange();
    range.setStart(copy.firstChild!, 0);
    range.setEnd(copy.firstChild!, 1);
    const first = range.getBoundingClientRect();
    const quote = element.firstElementChild!.getBoundingClientRect();
    return first.left >= quote.right && first.top < quote.bottom;
  })).toBe(true);
  expect(await statement.evaluate(element => getComputedStyle(element).padding)).toBe('8px');
});

test('Wall statements open full-width discussion statements and saved replies target their reply', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await roomFixtures(page, true);
  const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] };
  await page.route(url => url.pathname === '/api/v1/rooms/7/home', route => route.fulfill({ json: {
    roomId: '7', viewer_access: { kind: 'member', can_write: true, can_reply: true, entry_history: 'all' },
    members: [{ membershipId: '1', userId: '1', username: 'Rowan', latestEntry: {
      id: '301', createdAt: '2026-11-10', content, format: 'mixed_media', formatData: { title: 'Quiet work' }, room_statement: 'Listen to the pause.',
      savedResponses: [{ id: '430', entryId: '301', author: 'Mira', text: 'The saved ending.', savedAt: '2026-11-10', sourceTitle: 'Quiet work' }],
    } }],
  } }));
  await page.route(url => url.pathname === '/api/v1/entries/301', route => route.fulfill({ json: {
    entry: { id: 301, status: 'published', room_id: 7, room: { id: 7, name: 'Lanterns' }, user: { id: 1, username: 'Rowan' }, content, format: 'mixed_media', format_data: { title: 'Quiet work' }, room_statement: 'Listen to the pause.', viewer_access: { kind: 'member', can_write: true, can_reply: true } },
    replies: { data: Array.from({ length: 30 }, (_, index) => ({ id: 401 + index, status: 'published', created_at: `2026-11-10T12:${String(index).padStart(2, '0')}:00Z`, user: { id: index % 2 + 2, username: index % 2 ? 'Mira' : 'Jagger' }, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: index === 29 ? 'The saved ending.' : `Earlier reply ${index}. A longer response to give this discussion enough height to scroll.` }] }] } })), pagination: { page: 1, per_page: 50, next_page: null } },
  } }));
  await page.goto('/app/rooms/7');
  await page.getByRole('button', { name: "Read Rowan's statement", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/entries\/301/);
  const statement = page.getByText('Listen to the pause.', { exact: true });
  await expect(statement).toBeVisible();
  const frame = statement.locator('..').locator('..');
  await expect(frame).toHaveCSS('margin-right', '0px');
  await expect(frame).toHaveCSS('border-color', 'rgba(57, 47, 47, 0.22)');
  await page.goto('/app/rooms/7');
  await page.getByRole('button', { name: "Read Mira's feedback", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/entries\/301/);
  await expect(page.getByText('The saved ending.', { exact: true })).toBeInViewport();
});

for (const width of [390, 1280]) {
  test(`Room shared Project reuses Project entry cards at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await roomFixtures(page, true);
    await page.route(url => url.pathname === '/api/v1/entries/301/project-shares', route => route.fulfill({ json: {
      project: { name: 'Quiet sketches' }, room: { id: 7, name: 'Lanterns' }, nextCursor: null,
      items: [{ id: 301, user: { id: 2, username: 'Mira' }, created_at: '2026-11-10T12:00:00Z', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] }, format: 'mixed_media', format_data: { title: 'Quiet work' }, room_statement: 'Listen to the pause.', shared_feedback: [{ source_reply_id: 430, source_shared_entry_id: 301, source_room_id: 7, source_author_id: 3, author_name: 'Jagger', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Keep that quiet ending.' }] }] }, format: 'mixed_media', format_data: null }], saved_responses: [{ id: '431', entryId: '301', author: 'Mira', text: 'Saved after sharing.', savedAt: '2026-11-10', sourceTitle: 'Saved reply', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Saved after sharing.' }] }] } }] }],
    } }));
    await page.goto('/app/entries/301/shared-project');
    await expect(page.getByRole('heading', { name: 'Quiet sketches', exact: true })).toBeVisible();
    const card = page.locator('[id="entry-301"]');
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(card).toHaveCSS('border-radius', '20px');
    await expect(card).toHaveCSS('padding', '4px');
    await expect(card.getByText('Listen to the pause.', { exact: true })).toHaveCount(0);
    const statement = page.getByRole('button', { name: 'Read artist statement', exact: true });
    await expect(statement).toContainText('Listen to the pause.');
    await expect(statement).toHaveCSS('margin-right', '22px');
    await expect(page.getByRole('button', { name: "Read Mira's feedback", exact: true })).toBeVisible();
    const connector = page.getByTestId('timeline-connection-301');
    const lineBox = await connector.boundingBox();
    const cardBox = await card.boundingBox();
    expect(Math.abs(lineBox!.x + lineBox!.width / 2 - cardBox!.x - cardBox!.width / 2)).toBeLessThan(1);
    await expect(page.getByRole('button', { name: "Read Jagger's feedback", exact: true })).toBeVisible();
    await expect(page.getByTestId('timeline-connection-301')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open Room details', exact: true })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Entry options', exact: true })).toHaveCount(0);
    await card.getByRole('button', { name: 'Open entry', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/entries\/301$/);
  });
}

for (const width of [390, 1280]) {
  test(`Chat unseen badge clears after exposure while Wall updates remain at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await roomFixtures(page, true);
    const seen = new Set<number>();
    let wallUnseen = true;
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] };
    await page.route(url => url.pathname === '/api/v1/rooms/7/home', route => route.fulfill({ json: {
      roomId: '7', unseenEntries: wallUnseen ? { '301': 1 } : {}, viewer_access: { kind: 'member', can_write: true, can_reply: true, entry_history: 'all' },
      members: [{ membershipId: '1', userId: '2', username: 'Mira', latestEntry: { id: '301', createdAt: '2026-11-10', content, format: 'mixed_media', formatData: { title: 'Quiet work' } } }],
    } }));
    await page.route(url => url.pathname === '/api/v2/rooms/7/chat/messages', route => route.fulfill({ json: {
      messages: [1, 2].map(id => ({ id, kind: 'message', body: `Unread chat ${id}`, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Unread chat ${id}` }] }] }, author: { id: 2, display_username: 'Mira' }, created_at: '2026-11-10T12:00:00.000Z', client_nonce: null })),
      unseen_message_count: 2 - seen.size, next_cursor: null, present_user_ids: [], viewer_user_id: 1,
      viewer_access: { kind: 'member', can_send: true, can_paginate: true, history_limit: null },
    } }));
    await page.route(url => url.pathname === '/api/v2/rooms/7/chat/messages/seen', async route => {
      for (const id of route.request().postDataJSON().messageIds) seen.add(id);
      await route.fulfill({ json: { ok: true } });
    });
    await page.route(url => url.pathname === '/api/v1/entries/301', route => route.fulfill({ json: {
      entry: { id: 301, status: 'published', room_id: 7, room: { id: 7, name: 'Lanterns' }, user: { id: 2, username: 'Mira' }, content, format: 'mixed_media', format_data: { title: 'Quiet work' }, viewer_access: { kind: 'member', can_write: true, can_reply: true } },
      replies: { data: [], pagination: { page: 1, per_page: 50, next_page: null } },
    } }));
    await page.route(url => url.pathname === '/api/v1/entries/301/seen', async route => {
      if (route.request().postDataJSON().postVisible) wallUnseen = false;
      await route.fulfill({ json: { total: 0, entries: 0, replies: 0 } });
    });
    await page.goto('/app/rooms/7');
    await expect(page.getByLabel('2 unseen chat messages', { exact: true })).toBeVisible();
    const chatLabelBox = await page.getByRole('button', { name: 'Chat 2 unseen chat messages', exact: true }).getByText('Chat', { exact: true }).boundingBox();
    const chatBadgeBox = await page.getByLabel('2 unseen chat messages', { exact: true }).boundingBox();
    expect(chatBadgeBox!.x).toBeGreaterThan(chatLabelBox!.x + chatLabelBox!.width);
    expect(Math.abs(chatBadgeBox!.y + chatBadgeBox!.height / 2 - chatLabelBox!.y - chatLabelBox!.height / 2)).toBeLessThan(1);
    await expect(page.getByLabel('1 unseen update', { exact: true })).toBeVisible();
    expect(seen.size).toBe(0);
    await page.getByRole('button', { name: /Chat/ }).filter({ has: page.getByText('Chat', { exact: true }) }).click();
    await expect.poll(() => seen.size).toBe(2);
    await page.getByRole('button', { name: 'Close chat', exact: true }).click();
    await expect(page.getByLabel('2 unseen chat messages', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Chat', exact: true })).toBeVisible();
    await expect(page.getByLabel('1 unseen update', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Quiet work A quiet ending.', exact: true }).click();
    await expect.poll(() => wallUnseen).toBe(false);
    await page.getByRole('button', { name: 'Back to room', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Chat', exact: true })).toBeVisible();
    await expect(page.getByLabel('1 unseen update', { exact: true })).toHaveCount(0);
  });
}

for (const width of [390, 1280]) {
  test(`Wall member history uses Project cards and exposes earlier unseen activity at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await roomFixtures(page, true);
    const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] };
    await page.route(url => url.pathname === '/api/v1/rooms/7/home', route => route.fulfill({ json: {
      roomId: '7', unseenEntries: { '302': 1 }, viewer_access: { kind: 'member', can_write: true, can_reply: true, entry_history: 'all' },
      members: [{ membershipId: '2', userId: '2', username: 'Mira', latestEntry: { id: '301', createdAt: '2026-11-10', content, format: 'mixed_media', formatData: { title: 'Quiet work' } } }],
    } }));
    await page.route(url => url.pathname === '/api/v1/rooms/7/members/2/entries', route => route.fulfill({ json: {
      id: '2', userId: '2', viewerUserId: '1', username: 'Mira', displayUsername: 'Mira', isCurrentUser: false, roomId: '7', roomName: 'Lanterns', projects: [], introductionOverview: null,
      entries: [{ id: '301', createdAt: '2026-11-10', content, format: 'mixed_media', formatData: { title: 'Quiet work' }, replyCount: 3 }], pagination: { page: 1, perPage: 20, nextPage: null },
    } }));
    await page.goto('/app/rooms/7');
    await expect(page.getByRole('button', { name: '1 unseen reply', exact: true })).toBeVisible();
    await page.getByRole('button', { name: "View Mira's Room profile", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/rooms\/7\/members\/2$/);
    const card = page.locator('[id="entry-301"]');
    await expect(card).toHaveCSS('padding', '4px');
    await expect(card).toHaveCSS('border-radius', '20px');
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(card.getByRole('button', { name: 'Entry options', exact: true })).toHaveCount(0);
    await expect(card.getByText('3 replies', { exact: true })).toHaveCount(0);
    await card.getByRole('button', { name: 'Open entry', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/entries\/301$/);
    await page.goto('/app/rooms/7');
    const earlier = page.getByRole('button', { name: '1 unseen reply', exact: true });
    await expect(earlier.locator('div[aria-label]')).toHaveCount(0);
    await earlier.click();
    await expect(page).toHaveURL(/\/app\/entries\/302$/);
  });
}

test('the first return to Room home never flashes a stale unread badge during a slow refresh', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await roomFixtures(page, true);
  let read = false;
  let release!: () => void;
  const refresh = new Promise<void>(resolve => { release = resolve; });
  const content = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A quiet ending.' }] }] };
  await page.route(url => url.pathname === '/api/v1/rooms/7/home', async route => {
    if (read) await refresh;
    await route.fulfill({ json: {
      roomId: '7', unseenEntries: read ? {} : { '302': 1 }, viewer_access: { kind: 'member', can_write: true, can_reply: true, entry_history: 'all' },
      members: [{ membershipId: '2', userId: '2', username: 'Mira', latestEntry: { id: '301', createdAt: '2026-11-10', content, format: 'mixed_media', formatData: { title: 'Quiet work' } } }],
    } });
  });
  await page.route(url => url.pathname === '/api/v1/entries/302', route => route.fulfill({ json: {
    entry: { id: 302, status: 'published', room_id: 7, room: { id: 7, name: 'Lanterns' }, user: { id: 2, username: 'Mira' }, content, format: 'mixed_media', format_data: { title: 'Earlier work' }, viewer_access: { kind: 'member', can_write: true, can_reply: true } },
    replies: { data: [], pagination: { page: 1, per_page: 50, next_page: null } },
  } }));
  await page.route(url => url.pathname === '/api/v1/entries/302/seen', async route => {
    read = true;
    await route.fulfill({ json: { total: 0, entries: 0, replies: 0 } });
  });
  await page.goto('/app/rooms/7');
  await page.getByRole('button', { name: '1 unseen reply', exact: true }).click();
  await expect.poll(() => read).toBe(true);
  // Wait for cache invalidation to start its deliberately blocked refresh.
  await expect(page.getByRole('button', { name: 'Back to room', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back to room', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/rooms\/7$/);
  expect(await page.getByRole('button', { name: '1 unseen reply', exact: true }).count()).toBe(0);
  release();
  await expect(page.getByRole('button', { name: 'Chat', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '1 unseen reply', exact: true })).toHaveCount(0);
});

for (const firstUnseen of [143, 91]) {
  test(`Chat opens at first unseen message ${firstUnseen} instead of restoring old scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await roomFixtures(page, true);
    const all = Array.from({ length: 150 }, (_, index) => {
      const id = index + 1;
      return { id, kind: 'message', body: `Arrival message ${id}`, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Arrival message ${id}` }] }] }, author: { id: id % 2 + 2, display_username: id % 2 ? 'Mira' : 'Jagger' }, created_at: '2026-11-10T12:00:00.000Z', client_nonce: null };
    });
    await page.route(url => url.pathname === '/api/v2/rooms/7/chat/messages', route => {
      const url = new URL(route.request().url());
      const after = url.searchParams.get('after');
      const before = Number(url.searchParams.get('before') ?? 151);
      const messages = after !== null ? all.filter(message => message.id > Number(after)) : all.filter(message => message.id < before).slice(-50);
      return route.fulfill({ json: { messages, next_cursor: after !== null || messages[0]?.id === 1 ? null : messages[0]?.id,
        first_unseen_message_id: firstUnseen, unseen_message_count: 151 - firstUnseen, present_user_ids: [], viewer_user_id: 1,
        viewer_access: { kind: 'member', can_send: true, can_paginate: true, history_limit: null },
      } });
    });
    await page.goto('/app/rooms/7');
    await page.getByRole('button', { name: /Chat/ }).filter({ has: page.getByText('Chat', { exact: true }) }).click();
    const target = page.locator(`#chat-${firstUnseen}`);
    await expect(target).toBeInViewport();
    await expect(page.getByText('Finding message…', { exact: true })).toHaveCount(0);
    // Reading somewhere else must not override the unread arrival on reopening.
    const chat = page.getByLabel('Lanterns chat messages', { exact: true });
    await chat.hover();
    await page.mouse.wheel(0, -1200);
    await page.getByRole('button', { name: 'Close chat', exact: true }).click();
    await page.getByRole('button', { name: /Chat/ }).filter({ has: page.getByText('Chat', { exact: true }) }).click();
    await expect(target).toBeInViewport();
  });
}

for (const width of [1280, 390]) {
  test(`Chat shows new arrivals below older reading at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await roomFixtures(page);
    const initial = page.waitForResponse(response => response.url().includes('/chat/messages') && response.status() === 200);
    await page.goto('/app/rooms/7/chat');
    const snapshot = await (await initial).json();
    const timeline = page.getByLabel('Lanterns chat messages', { exact: true });
    await expect(timeline).toBeVisible();
    if (width === 1280) {
      await timeline.focus();
      await page.keyboard.press('PageUp');
    } else {
      await timeline.hover();
      await page.mouse.wheel(0, -600);
    }
    await expect(page.getByRole('button', { name: 'Scroll to bottom', exact: true })).toBeVisible();
    const incoming = { ...snapshot.messages.at(-1), id: 36, body: 'A fresh arrival', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A fresh arrival' }] }] } };
    await page.route('**/chat/messages*', route => route.fulfill({ json: { ...snapshot, messages: [...snapshot.messages, incoming] } }));
    // Exercise the production catch-up path, including SWR and the real list.
    const widths = await page.getByRole('button', { name: 'Scroll to bottom', exact: true }).evaluate(async button => {
      const samples: number[] = [];
      const start = performance.now();
      window.dispatchEvent(new Event('focus'));
      while (performance.now() - start < 700) {
        samples.push(button.getBoundingClientRect().width);
        await new Promise(requestAnimationFrame);
      }
      return samples;
    });
    expect(widths.at(-1)).toBeGreaterThan(widths[0] + 60);
    expect(widths.some(width => width > widths[0] + 2 && width < widths.at(-1)! - 2)).toBe(true);
    const indicator = page.getByRole('button', { name: 'New messages. Scroll to bottom', exact: true });
    await expect(indicator).toBeVisible();
    await expect(indicator.getByText('New messages', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`chat-new-messages-${width}.png`) });
    await indicator.click();
    await expect(indicator).toBeHidden();
    await expect(page.getByText('A fresh arrival', { exact: true })).toBeInViewport();
  });
}

for (const surface of ['chat', 'reply'] as const) {
  for (const width of [390, 1280]) {
    test(`${surface} composer keeps middle edits through wrapping at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await roomFixtures(page);
      await page.route(url => url.pathname === '/api/v1/mentions', route => route.fulfill({ json: {
        room_id: 7, targets: [{ id: 'user:3', target_type: 'user', target_id: '3', label: 'Alice', subtitle: null, avatar_url: null, icon: null, href: null }],
      } }));
      await page.route(url => url.pathname === '/api/v1/entries/301', route => route.fulfill({ json: {
        entry: { id: 301, status: 'published', room_id: 7, room: { id: 7, name: 'Lanterns' }, user: { id: 2, username: 'Mira' }, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quiet work.' }] }] }, format: 'mixed_media', format_data: {}, viewer_access: { kind: 'member', can_write: true, can_reply: true } },
        replies: { data: [], pagination: { page: 1, per_page: 50, next_page: null } },
      } }));
      await page.goto(surface === 'chat' ? '/app/rooms/7/chat' : '/app/entries/301', { waitUntil: "domcontentloaded" });
      const input = page.getByRole('textbox', { name: surface === 'chat' ? 'Message Lanterns' : 'Reply', exact: true });
      await expect(input).toBeVisible();
      await input.click();
      const timeline = page.getByLabel(surface === 'chat' ? 'Lanterns chat messages' : 'Discussion and replies', { exact: true });
      await timeline.dispatchEvent('scroll');
      await expect(input).toBeFocused();
      const original = 'The room is quiet.';
      await input.fill(original);
      await input.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(4, 4));
      await input.pressSequentially('small ', { delay: 30 });
      await expect(input).toHaveValue(original.slice(0, 4) + 'small ' + original.slice(4));
      expect(await input.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(10);
      await input.press('Shift+Enter');
      await input.pressSequentially('very ', { delay: 30 });
      await expect(input).toHaveValue('The small \nvery room is quiet.');
      await input.press('Backspace');
      await input.press('Backspace');
      await input.pressSequentially('y ', { delay: 30 });
      await expect(input).toHaveValue('The small \nvery room is quiet.');
      await input.fill(' room');
      await input.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(0, 0));
      await input.pressSequentially('@Al', { delay: 30 });
      await page.getByRole('button', { name: 'Mention Alice', exact: true }).click();
      await expect(input).toHaveValue('@Alice  room');
      expect(await input.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(7);
      await input.pressSequentially('quiet', { delay: 30 });
      await expect(input).toHaveValue('@Alice quiet room');
    });
  }
}

test("Room walkthrough keeps its heading on one line at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await roomFixtures(page, false, "1");
  await page.goto("/app/rooms/7");
  await page.getByRole("button", { name: "Show me around" }).click();
  const tip = page.getByRole("dialog", { name: "Everyone has a place" });
  const heading = tip.getByRole("heading");
  await expect(heading).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const lineCount = await heading.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set(Array.from(range.getClientRects(), rect => rect.top)).size;
  });
  expect(lineCount).toBe(1);
  await page.mouse.click(4, 4);
  await expect(tip).toBeVisible();
  await tip.getByRole("button", { name: "Close guide" }).click();
  await expect(tip).toBeHidden();
  await expect(page.getByRole("button", { name: "Room guide" })).toHaveCount(0);
  await page.goto("/app/rooms/8");
  await expect(page.getByRole("heading", { name: "Small Hours", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show me around" })).toHaveCount(0);
});
