import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import analysis from '../../../../frontend/.storybook/nowPlayingAudioAnalysis.json';
import { AUDIO_SPECTRUM_VERSION } from '../../../../types/audio-spectrum';

it('keeps the real playback excerpt paired with its generated production analysis', () => {
  const bytes = readFileSync('frontend/.storybook/assets/audio/ready-for-the-floor-excerpt.mp3');
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(analysis.sha256);
  expect(analysis.sha256).toBe(analysis.source.outputSha256);
  expect(analysis.spectrum.version).toBe(AUDIO_SPECTRUM_VERSION);
  expect(analysis.spectrum.peaks.length).toBe(analysis.spectrum.bands.length);
  expect(analysis.spectrum.peaks.length).toBeGreaterThan(100);
  expect(analysis.spectrum.peaks.length).toBeLessThanOrEqual(800);
  expect(analysis.duration).toBeCloseTo(analysis.source.durationSeconds, 3);
});
