import { afterEach, expect, it, vi } from 'vitest';
import { shareAppLink } from '../../../../frontend/src/lib/shareLink.web';
afterEach(() => vi.unstubAllGlobals());
it('copies an invitation on the frontend origin rather than the API origin', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  expect(await shareAppLink(`/auth/invite/${'a'.repeat(43)}`)).toBe('Link copied.');
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/auth/invite/${'a'.repeat(43)}`);
});
it('propagates clipboard failure so the invitation UI can offer retry', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Clipboard unavailable')) } });
  await expect(shareAppLink('/auth/invite/example')).rejects.toThrow('Clipboard unavailable');
});
