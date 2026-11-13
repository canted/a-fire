import { describe, expect, it } from 'vitest';
import { attackReleaseSpectrum, audioOnlyFlamePoints, bandBloomExpansion, bandDrivenBloomPoints, carvedBloomPoints, compressedBloomRadius, expressiveBloomPoints, flameBloomPoints, followPeakEnvelope, quietBloomScale, sampleNowPlayingSpectrum, spectralBloomPoints, studyContourPath } from '../../../../frontend/src/features/content/nowPlayingStudyModel';
import type { AudioSpectrum } from '../../../../types/audio-spectrum';

const spectrum: AudioSpectrum = { version: 3, status: 'ready', peaks: [0.2, 0.8], bands: [[0, 0.2, 1], [1, 0.8, 0]] };
describe('now-playing spectral sampling', () => {
  it('interpolates amplitude and all bands from the same playback position', () => {
    const middle = sampleNowPlayingSpectrum(spectrum, 5, 10);
    expect(middle.peak).toBeCloseTo(0.5);
    expect(middle.bands).toEqual([0.5, 0.5, 0.5]);
    expect(sampleNowPlayingSpectrum(spectrum, -4, 10)).toEqual({ peak: 0.2, bands: [0, 0.2, 1] });
    expect(sampleNowPlayingSpectrum(spectrum, 40, 10)).toEqual({ peak: 0.8, bands: [1, 0.8, 0] });
  });
  it('uses a neutral shape for unavailable, unpaired or invalid-duration analysis', () => {
    const neutral = { peak: 0, bands: [0, 0, 0] };
    expect(sampleNowPlayingSpectrum(undefined, 1, 10)).toEqual(neutral);
    expect(sampleNowPlayingSpectrum({ version: 3, status: 'pending' }, 1, 10)).toEqual(neutral);
    expect(sampleNowPlayingSpectrum({ ...spectrum, bands: [[0, 1, 0]] }, 1, 10)).toEqual(neutral);
    expect(sampleNowPlayingSpectrum(spectrum, 1, 0)).toEqual(neutral);
    expect(sampleNowPlayingSpectrum(spectrum, 1, Number.NaN)).toEqual(neutral);
  });
});


it('sharpens three convex crests rather than pointing into the cavities', () => {
  for (const frame of [{ peak: 0, bands: [0, 0, 0] as [number, number, number] },
    { peak: 0.8, bands: [0.2, 0.7, 1] as [number, number, number] }]) {
    const points = carvedBloomPoints(frame);
    const radius = (point: typeof points[number]) => Math.hypot(point.x - 12, point.y - 12);
    const crests = points.flatMap((point, i) => point.pointed ? [i] : []);
    expect(crests).toEqual([0, 16, 32]);
    for (const i of crests) {
      expect(radius(points[i])).toBeGreaterThan(radius(points[(i + 47) % 48]));
      expect(radius(points[i])).toBeGreaterThan(radius(points[(i + 1) % 48]));
    }
    expect(points.every(point => radius(point) <= 10.500001)).toBe(true);
  }
});


it('makes the quiet bloom small while preserving its full-energy geometry', () => {
  expect(quietBloomScale(0)).toBeCloseTo(0.17);
  expect(quietBloomScale(0.1)).toBeCloseTo(0.17);
  expect(quietBloomScale(0.2)).toBeLessThan(0.5);
  expect(quietBloomScale(0.35)).toBe(1);
  expect(quietBloomScale(0.8)).toBe(1);
});

it('morphs a quiet circular ember into a bounded flame with rising concavities', () => {
  const quiet = { peak: 0, bands: [0, 0, 0] as [number, number, number] };
  const loud = { peak: 0.8, bands: [0.7, 0.5, 0.9] as [number, number, number] };
  const ember = flameBloomPoints(quiet, 0, true);
  for (const point of ember) expect(Math.hypot(point.x - 12, point.y - 21)).toBeCloseTo(1.19);
  const flame = flameBloomPoints(loud, 0, true);
  const fullFlame = flameBloomPoints(loud, 0, false);
  flame.forEach((point, i) => expect(point.y).toBeCloseTo(fullFlame[i].y, 10));
  expect(flame.filter(point => point.pointed)).toHaveLength(2);
  expect(flameBloomPoints(loud, 0.4, true)[40].y).not.toBeCloseTo(flame[40].y);
  expect(flame.every(point => point.x >= 1.7 && point.x <= 22.3 && point.y >= 1.7 && point.y <= 22.3)).toBe(true);
  const path = studyContourPath(flame);
  expect(path).not.toMatch(/NaN|Infinity/);
  expect(path.endsWith(' Z')).toBe(true);
});


it('maps the audio-only flame entirely from the spectral frame', () => {
  const frame = { peak: 0.8, bands: [0.2, 0.6, 0.9] as [number, number, number] };
  expect(audioOnlyFlamePoints(frame)).toEqual(audioOnlyFlamePoints({ ...frame, bands: [...frame.bands] }));
  expect(audioOnlyFlamePoints({ ...frame, bands: [0.9, 0.1, 0.2] })).not.toEqual(audioOnlyFlamePoints(frame));
});

it('responds quickly to a rise and settles substantially more slowly after it', () => {
  const rise = followPeakEnvelope(0, 1, 0.025);
  const falling = followPeakEnvelope(1, 0, 0.025);
  expect(rise).toBeGreaterThan(0.6);
  expect(falling).toBeGreaterThan(0.95);
  const source: AudioSpectrum = { version: 3, status: 'ready', peaks: [0, 1, 0, 0, 0], bands: Array.from({ length: 5 }, () => [0, 0, 0]) };
  const followed = attackReleaseSpectrum(source, 0.1)!;
  expect(followed.peaks![1]).toBeGreaterThan(0.6);
  expect(followed.peaks![2]).toBeGreaterThan(0.6);
  expect(followed).toEqual(attackReleaseSpectrum(source, 0.1));
  expect(source.peaks).toEqual([0, 1, 0, 0, 0]);
});

it('bounds overall expansion while allowing stronger width and height changes', () => {
  const radii = [0, 0.1, 0.3, 0.6, 1].map(compressedBloomRadius);
  expect(radii[0]).toBeCloseTo(1.8);
  expect(radii.at(-1)).toBeCloseTo(7.2);
  expect(radii).toEqual([...radii].sort((a, b) => a - b));
  const extent = (bands: [number, number, number]) => {
    const points = expressiveBloomPoints({ peak: 0.6, bands });
    return { width: Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x)),
      height: Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y)) };
  };
  const low = extent([1, 0.5, 0]), high = extent([0, 0.5, 1]);
  expect(low.width).toBeGreaterThan(low.height);
  expect(high.height).toBeGreaterThan(high.width);
});


it('anchors ember-to-flame growth at the base with little downward travel', () => {
  const bands: [number, number, number] = [0.7, 0.5, 0.9];
  const quiet = flameBloomPoints({ peak: 0, bands }, 0, true);
  const loud = flameBloomPoints({ peak: 0.8, bands }, 0, true);
  const extent = (points: typeof quiet) => ({
    top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y)),
    width: Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x)),
  });
  const ember = extent(quiet), flame = extent(loud);
  expect(ember.top - flame.top).toBeGreaterThan((flame.width - ember.width));
  for (const peak of [0, 0.1, 0.2, 0.35, 0.8, 1]) {
    expect(extent(flameBloomPoints({ peak, bands }, 0.4, true)).bottom).toBeLessThanOrEqual(ember.bottom + 0.15);
  }
});


it('holds the upward bloom lower edge while growing predominantly upward', () => {
  const bands: [number, number, number] = [0.7, 0.5, 0.9];
  const extents = (peak: number) => {
    const points = spectralBloomPoints({ peak, bands }, true);
    return { top: Math.min(...points.map(p => p[1])), bottom: Math.max(...points.map(p => p[1])),
      width: Math.max(...points.map(p => p[0])) - Math.min(...points.map(p => p[0])) };
  };
  const quiet = extents(0), loud = extents(0.8);
  expect(quiet.top).toBeGreaterThan(18);
  for (const peak of [0, 0.1, 0.2, 0.35, 0.8, 1]) expect(extents(peak).bottom).toBeCloseTo(21.2, 10);
  expect(quiet.top - loud.top).toBeGreaterThan(loud.width - quiet.width);
  expect(loud.top).toBeGreaterThan(1.7);
});


it('combines directional band contributions without exceeding the available expansion', () => {
  expect(bandBloomExpansion([1, 0, 0])).toEqual({ width: 1, height: 0.25 });
  expect(bandBloomExpansion([0, 1, 0])).toEqual({ width: 0.55, height: 0.55 });
  expect(bandBloomExpansion([0, 0, 1]).width).toBeCloseTo(0.15);
  expect(bandBloomExpansion([0, 0, 1]).height).toBe(1);
  expect(bandBloomExpansion([1, 1, 1])).toEqual({ width: 1, height: 1 });
  const mixed = bandBloomExpansion([0.5, 0.5, 0.5]);
  expect(mixed.width).toBeGreaterThan(0.5);
  expect(mixed.height).toBeGreaterThan(0.5);
  for (const bass of [0, 0.5, 1]) for (const mid of [0, 0.5, 1]) for (const treble of [0, 0.5, 1]) {
    const points = bandDrivenBloomPoints({ peak: 1, bands: [bass, mid, treble] });
    expect(Math.max(...points.map(p => p[1]))).toBeCloseTo(21.2);
    expect(Math.min(...points.map(p => p[1]))).toBeGreaterThanOrEqual(1.19);
    expect(Math.min(...points.map(p => p[0]))).toBeGreaterThanOrEqual(1.99);
    expect(Math.max(...points.map(p => p[0]))).toBeLessThanOrEqual(22.01);
  }
});
