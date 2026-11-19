import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, test } from "../fixtures/integration";
import { prisma } from "../fixtures/database";
import { createUserCommunityFixture } from "../fixtures/factory";
import { E2E_API_ORIGIN, E2E_MEMBER_EMAIL } from "../config";
import { audioPlayback, observeAudioPlayback } from "../fixtures/audioPlayback";

test.afterAll(async () => { await prisma.$disconnect(); });

for (const width of [390, 1280]) {
  test(`persisted audio viewer links its Room, reveals composition and presents replies at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 660 });
    await observeAudioPlayback(page);
    await page.addInitScript(() => {
      const original = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        const gain = original.call(this), ramp = gain.gain.linearRampToValueAtTime.bind(gain.gain), context = this;
        gain.gain.linearRampToValueAtTime = (value, time) => {
          const state = window as unknown as { audioSeekRamps?: { value: number; duration: number }[] };
          (state.audioSeekRamps ??= []).push({ value, duration: time - context.currentTime });
          return ramp(value, time);
        };
        return gain;
      };
    });
    const fixture = await createUserCommunityFixture({ email: E2E_MEMBER_EMAIL, roomName: `Audio viewer ${randomUUID()}`, skipEmailCleanup: true });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: fixture.userId } });
    const room = await prisma.room.findUniqueOrThrow({ where: { id: fixture.roomId } });
    const key = `e2e-audio/${randomUUID()}.wav`;
    const file = resolve(process.env.UPLOADS_STORAGE_ROOT ?? "storage", key);
    mkdirSync(dirname(file), { recursive: true });
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=24", file]);
    const now = new Date();
    const blob = await prisma.activeStorageBlob.create({ data: { key, filename: "Viewer study.wav", content_type: "audio/wav", service_name: "local", byte_size: statSync(file).size, created_at: now } });
    const asset = await prisma.audioAsset.create({ data: { blob_id: blob.id, owner_id: fixture.userId, source_type: "Post", source_id: fixture.entryId, title: "Viewer study", original_filename: "Viewer study.wav", processing_status: "ready", duration_ms: 24000, created_at: now, updated_at: now } });
    const projectAsset = await prisma.audioAsset.create({ data: { blob_id: blob.id, owner_id: fixture.userId, source_type: "Post", source_id: fixture.sourceEntryId, title: "Project viewer study", original_filename: "Viewer study.wav", processing_status: "ready", duration_ms: 24000, created_at: now, updated_at: now } });
    try {
      await prisma.activeStorageAttachment.create({ data: { record_type: "Post", record_id: fixture.sourceEntryId, blob_id: blob.id, name: "audio", created_at: now } });
      const sourceDocument = await prisma.document.findFirstOrThrow({ where: { docable_type: "Post", docable_id: fixture.sourceEntryId } });
      await prisma.document.update({ where: { id: sourceDocument.id }, data: { content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: projectAsset.id, nodeId: "project-viewer-study" } }] } } });
      await prisma.activeStorageAttachment.create({ data: { record_type: "Post", record_id: fixture.entryId, blob_id: blob.id, name: "audio", created_at: now } });
      const document = await prisma.document.findFirstOrThrow({ where: { docable_type: "Post", docable_id: fixture.entryId } });
      await prisma.document.update({ where: { id: document.id }, data: { content: { type: "doc", content: [{ type: "audio", attrs: { audioAssetId: asset.id, nodeId: "viewer-study" } }] } } });
      const state = await page.context().storageState();
      const session = JSON.parse(state.origins.flatMap(origin => origin.localStorage).find(item => item.name === "afire.preview.session")!.value);
      const api = { headers: { Authorization: `Bearer ${session.accessToken}` } };
      const commentPath = `${E2E_API_ORIGIN}/api/v1/entries/${fixture.entryId}/audio-comments`;
      const created = await page.request.post(commentPath, { ...api, data: { assetId: asset.id, seconds: 2, body: "Keep this entrance." } });
      expect(created.ok()).toBe(true);
      const response = await page.request.get(`${commentPath}?audio_asset_id=${asset.id}`, api);
      expect((await response.json()).room).toEqual({ id: fixture.roomId, name: room.name });

      await page.goto(`/app/entries/${fixture.entryId}`);
      await page.getByRole("button", { name: "Open audio in media viewer", exact: true }).click();
      const close = page.getByRole("button", { name: "Close media viewer", exact: true });
      await expect(close).toBeVisible();
      const zoom = page.getByRole("button", { name: "Zoom out to full waveform", exact: true });
      const roomLink = page.getByRole("link", { name: `Open ${room.name}`, exact: true });
      await expect(roomLink).toHaveAttribute("href", `/app/rooms/${fixture.roomId}`);
      const marker = page.getByRole("button", { name: `1 comment at 0:02. ${user.username}: Keep this entrance.`, exact: true });
      await expect(marker).toBeVisible();
      await zoom.click();
      await expect(page.getByRole("button", { name: "Zoom in to ten seconds", exact: true })).toBeVisible();
      const markerAnchor = (await marker.boundingBox())!.x;
      await marker.click();
      const popup = page.getByRole("menu");
      await expect(popup.getByLabel(`${user.username} avatar`, { exact: true })).toBeVisible();
      await expect(popup.getByText(user.username, { exact: true })).toHaveCSS("font-family", /BarlowCondensedBold/);
      await expect(popup.getByText("Keep this entrance.", { exact: true })).toBeVisible();
      await expect(popup.getByText("You", { exact: true })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect.poll(async () => (await audioPlayback(page)).paused).toBe(false);
      await expect.poll(async () => (await audioPlayback(page)).position).toBeGreaterThan(2.25);
      const preview = page.getByTestId("audio-comment-preview");
      await expect(preview).toHaveText("Keep this entrance.");
      await expect(preview).toHaveCSS("font-family", "Lato");
      const viewport = page.locator("[data-audio-timeline-scroll]");
      const viewportWidth = (await viewport.boundingBox())!.width;
      await expect.poll(async () => (await marker.boundingBox())!.width).toBeCloseTo(viewportWidth / 2, 0);
      expect((await marker.boundingBox())!.height).toBe(20);
      expect((await marker.boundingBox())!.x).toBeCloseTo(markerAnchor, 2);
      // The production session clock must update between sparse browser audio events.
      const updates = await page.getByRole("slider", { name: "Seek Viewer study" }).evaluate(node => new Promise<number>(resolve => {
        let count = 0;
        const observer = new MutationObserver(records => { count += records.filter(record => record.attributeName === "aria-valuenow").length; });
        observer.observe(node, { attributes: true, attributeFilter: ["aria-valuenow"] });
        setTimeout(() => { observer.disconnect(); resolve(count); }, 450);
      }));
      expect(updates).toBeGreaterThan(3);
      // A moving 1.5px line on fractional left offsets shimmered in full view.
      // Keep the existing cursor mounted and its line aligned to physical pixels.
      const cursor = page.getByTestId("audio-timeline-cursor");
      const paint = await cursor.evaluate(async node => {
        const samples = [];
        for (let index = 0; index < 8; index++) {
          const bounds = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          samples.push({ x: bounds.x * devicePixelRatio, width: bounds.width * devicePixelRatio, transform: style.transform, connected: node.isConnected });
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        return samples;
      });
      for (const sample of paint) {
        expect(sample.connected).toBe(true);
        expect(Math.abs(sample.x - Math.round(sample.x))).toBeLessThan(0.01);
        expect(Math.abs(sample.width - Math.round(sample.width))).toBeLessThan(0.01);
        expect(sample.transform).not.toBe("none");
      }

      await viewport.click({ position: { x: viewportWidth * 0.6, y: 120 } });
      await expect.poll(async () => (await audioPlayback(page)).position).toBeGreaterThan(14.3);
      await expect.poll(async () => (await audioPlayback(page)).paused).toBe(false);
      await expect.poll(async () => page.evaluate(() => (window as unknown as { audioSeekRamps?: { value: number }[] }).audioSeekRamps?.slice(-2).map(fade => fade.value))).toEqual([0, 1]);
      const fades = await page.evaluate(() => (window as unknown as { audioSeekRamps: { value: number; duration: number }[] }).audioSeekRamps);
      expect(fades.slice(-2).map(fade => fade.value)).toEqual([0, 1]);
      for (const fade of fades.slice(-2)) expect(fade.duration).toBeCloseTo(0.005, 3);
      await page.getByRole("button", { name: /Comment at/ }).click();
      const input = page.getByRole("textbox", { name: "Comment on audio", exact: true });
      await expect(input).toBeFocused();
      await expect(input).toHaveCSS("background-color", "rgb(255, 255, 255)");
      const save = page.getByRole("button", { name: "Save comment", exact: true });
      await expect(save).toBeInViewport({ ratio: 1 });
      await expect(roomLink.getByText(room.name!, { exact: true })).toHaveCSS("font-family", "Lato");
      await input.fill("A persisted timeline reply.");
      await save.click();
      await expect(input).toHaveCount(0);
      await expect.poll(async () => (await (await page.request.get(`${commentPath}?audio_asset_id=${asset.id}`, api)).json()).comments.some((comment: { body: string }) => comment.body === "A persisted timeline reply.")).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`persisted-audio-${width}.png`) });
      await viewport.click({ position: { x: viewportWidth * 0.25, y: 120 } });
      await expect.poll(async () => (await audioPlayback(page)).position).toBeGreaterThan(5.9);
      await expect.poll(async () => (await audioPlayback(page)).paused).toBe(false);
      await page.getByLabel("Media viewer", { exact: true }).getByRole("button", { name: "Pause audio", exact: true }).click();
      await close.click();
      // The same entry identity must survive opening the viewer from the session indicator.
      await page.getByRole("button", { name: "Audio paused: Viewer study. Open media viewer", exact: true }).click();
      await expect(roomLink).toBeVisible();
      await expect(page.getByRole("button", { name: /A persisted timeline reply/ })).toHaveCount(1);
      await roomLink.click();
      await expect(page).toHaveURL(`/app/rooms/${fixture.roomId}`);
      await expect(close).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Chat", exact: true })).toBeVisible();

      // Project media routes use the same persisted viewer, with private comment scope.
      const projectComment = await page.request.post(`${E2E_API_ORIGIN}/api/v1/entries/${fixture.sourceEntryId}/audio-comments`, {
        ...api, data: { assetId: projectAsset.id, seconds: 3, body: "A private Project comment." },
      });
      expect(projectComment.ok()).toBe(true);
      await page.goto(`/app/projects/${fixture.projectId}/entries/${fixture.sourceEntryId}`);
      await page.getByRole("button", { name: "Open audio in media viewer", exact: true }).click();
      await expect(page).toHaveURL(`/app/projects/${fixture.projectId}/entries/${fixture.sourceEntryId}/media/0`);
      await expect(close).toBeVisible();
      await page.getByRole("button", { name: `1 comment at 0:03. ${user.username}: A private Project comment.`, exact: true }).click();
      await expect(page.getByRole("menu").getByText(user.username, { exact: true })).toBeVisible();
      await expect(roomLink).toHaveCount(0);
      await page.keyboard.press("Escape");
      await close.click();
      await expect(page).toHaveURL(`/app/projects/${fixture.projectId}/entries/${fixture.sourceEntryId}`);
    } finally {
      await prisma.audioAnnotation.deleteMany({ where: { audio_asset_id: { in: [asset.id, projectAsset.id] } } });
      await prisma.activeStorageAttachment.deleteMany({ where: { blob_id: blob.id } });
      await prisma.audioAsset.deleteMany({ where: { id: { in: [asset.id, projectAsset.id] } } });
      await prisma.activeStorageBlob.delete({ where: { id: blob.id } });
      rmSync(file, { force: true });
    }
  });
}
