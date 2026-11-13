import { expect, test } from '../fixtures/integration';
import { createUserCommunityFixture } from '../fixtures/factory';
import { E2E_MEMBER_EMAIL } from '../config';
import { prisma } from '../factories';
import { latestOtp } from '../fixtures/otp';
import { testWebAuthnEnvironment } from '../../../server/runtime/test-environment.mjs';

test.use({ baseURL: testWebAuthnEnvironment(process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${process.env.TEST_FRONTEND_PORT ?? '5174'}`).WEBAUTHN_ORIGINS });

for (const width of [390, 1440]) {
  test(`single-use Room link creation, email signup, claiming and revocation at ${width}px`, async ({ page, browser, baseURL, browserName }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    const roomName = `Invitation ${crypto.randomUUID()}`;
    const fixture = await createUserCommunityFixture({ email: E2E_MEMBER_EMAIL, roomName, skipEmailCleanup: true });
    await page.goto(`/app/rooms/${fixture.roomId}/settings#invites`);
    await page.getByRole('button', { name: 'Create invitation link', exact: true }).click();
    await expect(page.getByText('Invitation link created. Copy it below to share.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send invite', exact: true })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async () => { throw new Error('Clipboard unavailable'); },
      } });
    });
    await page.getByRole('button', { name: 'Copy link', exact: true }).click();
    await expect(page.getByText('Could not copy the link. Try again.', { exact: true })).toBeInViewport();
    await expect(page.getByText('Link copied.', { exact: true })).toHaveCount(0);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async (value: string) => { (window as unknown as { copiedInvite: string }).copiedInvite = value; },
      } });
    });
    await page.getByRole('button', { name: 'Copy link', exact: true }).click();
    await expect(page.getByText('Link copied.', { exact: true })).toBeVisible();
    await expect(page.getByText('Link copied.', { exact: true })).toBeInViewport();
    await expect(page.getByText('Could not copy the link. Try again.', { exact: true })).toHaveCount(0);
    const invitation = await prisma.invite.findFirstOrThrow({ where: { room_id: fixture.roomId, email: null }, orderBy: { id: 'desc' } });
    expect(await page.evaluate(() => (window as unknown as { copiedInvite: string }).copiedInvite)).toBe(new URL(`/auth/invite/${invitation.token}`, baseURL).href);
    await page.screenshot({ path: info.outputPath(`manage-invitation-${width}.png`) });
    const context = await browser.newContext({ hasTouch: true, storageState: { cookies: [], origins: [] }, viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    const invitee = await context.newPage();
    const protectedRoomRequests: string[] = [];
    const recordProtectedRoomRequest = (request: import('@playwright/test').Request) => {
      if (new RegExp(`/api/v[12]/rooms/${fixture.roomId}(?:/|\\?|$)`).test(request.url())) protectedRoomRequests.push(request.url());
    };
    invitee.on('request', recordProtectedRoomRequest);
    try {
      await invitee.goto(new URL(`/auth/invite/${invitation.token}`, baseURL).href);
      await expect(invitee.getByText(new RegExp(`invited you to`))).toContainText(roomName);
      await invitee.screenshot({ path: info.outputPath(`invitation-${width}.png`) });
      expect((await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } })).used_at).toBeNull();
      await invitee.getByRole('button', { name: 'Accept invitation', exact: true }).tap();
      const email = `${crypto.randomUUID()}@invite-link.test`;
      await invitee.getByRole('textbox', { name: 'Email address' }).fill(email);
      await invitee.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(invitee.getByRole('textbox', { name: 'Verification code' })).toBeVisible();
      await expect(invitee).toHaveURL(new RegExp(`/auth/invite/${invitation.token}$`));
      // Requesting a code does not claim the invitation or expose protected Room data.
      expect((await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } })).used_at).toBeNull();
      expect(protectedRoomRequests).toEqual([]);
      invitee.off('request', recordProtectedRoomRequest);
      await invitee.getByRole('textbox', { name: 'Verification code' }).fill(await latestOtp(email));
      await invitee.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(invitee).toHaveURL(new RegExp(`/app/rooms/${fixture.roomId}$`));
      await expect(invitee.getByRole('button', { name: 'Add entry', exact: true })).toBeVisible({ timeout: 10_000 });
      const recipient = await prisma.user.findUniqueOrThrow({ where: { email } });
      const claimedInvite = await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } });
      expect(claimedInvite.used_at).not.toBeNull();
      expect(claimedInvite.claimed_by_user_id).toBe(recipient.id);
      expect(await prisma.roomMembership.findFirst({ where: { room_id: fixture.roomId, user_id: recipient.id, disabled: false } })).not.toBeNull();
      await expect(invitee.getByRole('heading', { name: `Welcome to ${roomName}.`, exact: true })).toBeVisible();
      await invitee.screenshot({ path: info.outputPath(`joined-room-${width}.png`) });
      await invitee.getByRole('button', { name: 'I’ll explore', exact: true }).click();
      await invitee.reload();
      await expect(invitee.getByRole('button', { name: 'Add entry', exact: true })).toBeVisible();
      await expect(invitee.getByRole('heading', { name: `Welcome to ${roomName}.`, exact: true })).toHaveCount(0);
      await expect(invitee.getByRole('button', { name: 'Room guide', exact: true })).toBeVisible();
      if (browserName === 'chromium' && width === 390) {
        const cdp = await context.newCDPSession(invitee);
        await cdp.send('WebAuthn.enable');
        await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
        await invitee.goto(new URL('/app/passkeys', baseURL).href);
        await invitee.getByRole('textbox', { name: 'Passkey name' }).fill('Invite phone');
        await invitee.getByRole('button', { name: 'Add a passkey', exact: true }).click();
        await expect(invitee.getByText('Invite phone', { exact: true })).toBeVisible();
        await invitee.goto(new URL('/app/profile', baseURL).href);
        await invitee.getByRole('button', { name: 'Sign out', exact: true }).click();
        await expect(invitee.getByRole('button', { name: 'Use a passkey', exact: true })).toBeVisible();
        await invitee.goto(new URL(`/auth/invite/${invitation.token}`, baseURL).href);
        await invitee.getByRole('button', { name: 'Accept invitation', exact: true }).tap();
        await invitee.getByRole('button', { name: 'Use a passkey', exact: true }).click();
        await expect(invitee).toHaveURL(new RegExp(`/app/rooms/${fixture.roomId}$`));
        await expect(invitee.getByRole('heading', { name: `Welcome to ${roomName}.`, exact: true })).toHaveCount(0);
      }
      const claimed = await prisma.invite.findUniqueOrThrow({ where: { id: invitation.id } });
      expect(claimed.claimed_by_user_id).not.toBeNull();
      await page.reload();
      await expect(page.getByRole('button', { name: 'Copy link', exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Create invitation link', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Revoke link', exact: true })).toBeVisible();
      const revoke = await prisma.invite.findFirstOrThrow({ where: { room_id: fixture.roomId, email: null }, orderBy: { id: 'desc' } });
      await page.getByRole('button', { name: 'Revoke link', exact: true }).click();
      await expect(page.getByText('Invitation link revoked.', { exact: true })).toBeVisible();
      await invitee.goto(new URL(`/auth/invite/${revoke.token}`, baseURL).href);
      await expect(invitee.getByText('This invitation has expired. Ask for a new link.')).toBeVisible();
      await expect(invitee.getByRole('button', { name: 'Accept invitation', exact: true })).toBeDisabled();
    } finally { await context.close(); }
  });
}
