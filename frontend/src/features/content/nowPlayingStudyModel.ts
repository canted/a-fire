import { type AudioSpectrum } from "../../../../types/audio-spectrum";
import type { SpectralFrame, Bands } from "../../lib/spectralWaveform";

const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
export { sampleNowPlayingSpectrum } from "../../lib/audioIndicator";

/** Three convex crests are sharpened; the intervening folds stay shallow. */
export function carvedBloomPoints(frame: SpectralFrame) {
  return Array.from({ length: 48 }, (_, i) => {
    const localAngle = i * Math.PI / 24;
    const angle = localAngle + (frame.bands[0] - frame.bands[2]) * 0.35;
    // Three shallow folds. Tips sit exactly on the outward crests, never in valleys.
    const pointed = i % 16 === 0;
    const band = frame.bands[Math.floor(i / 16)];
    const radius = Math.min(10.5, 6.5 + frame.peak * 1.2 +
      Math.cos(localAngle * 3) * (1.15 + frame.bands[0] * 0.45) +
      Math.cos(localAngle) * (frame.bands[1] - frame.bands[2]) * 0.4 +
      (pointed ? 0.7 + band * (0.8 + frame.peak * 0.8) : 0));
    return { x: 12 + Math.cos(angle) * radius, y: 12 + Math.sin(angle) * radius, pointed };
  });
}

export type StudyContourPoint = { x: number; y: number; pointed: boolean };
/** Only attenuate quiet material; retain the approved loud bloom geometry exactly. */
export function quietBloomScale(peak: number) {
  const energy = clamp((peak - 0.1) / 0.25);
  return 0.17 + 0.83 * energy * energy * (3 - 2 * energy);
}

/** Sample the supplied flame's outer silhouette, with rising/filling concavities. */
export function flameBloomPoints(frame: SpectralFrame, seconds: number | undefined, fromEmber: boolean): StudyContourPoint[] {
  const energy = (quietBloomScale(frame.peak) - 0.17) / 0.83;
  const fill = seconds === undefined ? frame.bands[1] : (1 + Math.sin(seconds * 5.2 + frame.bands[1] * 2)) / 2;
  const notch = [10.4, 9.4 - fill * 3.8 * energy];
  const top = [13.1, 2.4], right = [20, 14], bottom = [12, 21], left = [4.2, 14.3], tongue = [7.4, 5.8];
  const curves = [
    [top, [16.2, 4.8], [20, 9.1], right],
    [right, [20.8, 18.2], [16.6, 21.4], bottom],
    [bottom, [7.4, 21.4], [3.8, 18], left],
    [left, [4.2, 11.3], [5.8, 8.1], tongue],
    [tongue, [8.2, 6.3], [9.2, notch[1] + 0.2], notch],
    [notch, [11.2, notch[1] - 1], [12, 4.2], top],
  ];
  const blend = fromEmber ? energy : 1;
  const scale = fromEmber ? quietBloomScale(frame.peak) : 0.4 + energy * 0.6;
  return curves.flatMap((curve, segment) => Array.from({ length: 8 }, (_, step) => {
    const t = step / 8, u = 1 - t;
    let x = u ** 3 * curve[0][0] + 3 * u * u * t * curve[1][0] + 3 * u * t * t * curve[2][0] + t ** 3 * curve[3][0];
    const y = u ** 3 * curve[0][1] + 3 * u * u * t * curve[1][1] + 3 * u * t * t * curve[2][1] + t ** 3 * curve[3][1];
    const height = Math.max(0, (18 - y) / 16);
    // Contour ripples travel upward in playback time, filling behind each crest.
    const lean = seconds === undefined ? frame.bands[0] - frame.bands[2] : Math.sin(seconds * 5.4 + frame.bands[0] * 2);
    const ripple = seconds === undefined
      ? (frame.bands[2] - 0.5) * 2 * Math.cos(height * 6 + frame.bands[1] * 2)
      : Math.sin(height * 10 - seconds * 7.5 + frame.bands[2] * 2);
    x += lean * height * energy * 0.8;
    if (x > 12) x -= ripple * height * energy * 1.15;
    const angle = -Math.PI / 2 + (segment * 8 + step) / 48 * Math.PI * 2;
    const baseY = fromEmber ? 21 : 12;
    const circleX = 12 + Math.cos(angle) * 7, circleY = baseY + Math.sin(angle) * 7;
    // Keep the ember at the fuel bed; growth rises from that anchor.
    const widthScale = fromEmber ? scale * (1 - energy * 0.14) : scale;
    return {
      x: Math.max(1.7, Math.min(22.3, 12 + ((circleX + (x - circleX) * blend) - 12) * widthScale)),
      y: Math.max(1.7, Math.min(22.3, baseY + ((circleY + (y - circleY) * blend) - baseY) * scale)),
      pointed: step === 0 && (segment === 0 || segment === 4) && blend > 0.65,
    };
  }));
}

/** Shared smooth contour; zero tangents preserve selected convex tips. */
export function studyContourPath(points: StudyContourPoint[]) {
  if (!points.length) return "";
  return `M${points[0].x},${points[0].y} ` + points.map((point, i, all) => {
    const before = all[(i + all.length - 1) % all.length], next = all[(i + 1) % all.length], after = all[(i + 2) % all.length];
    const tension = point.pointed ? 0 : 1 / 6, nextTension = next.pointed ? 0 : 1 / 6;
    return `C${point.x + (next.x - before.x) * tension},${point.y + (next.y - before.y) * tension} ` +
      `${next.x - (after.x - point.x) * nextTension},${next.y - (after.y - point.y) * nextTension} ${next.x},${next.y}`;
  }).join(" ") + " Z";
}

/** A pure spectral mapping: no playback-time oscillator enters this silhouette. */
export function audioOnlyFlamePoints(frame: SpectralFrame) {
  return flameBloomPoints(frame, undefined, false);
}

/** A soft logarithmic transfer compresses the overall diameter to 3.6–14.4px. */
export function compressedBloomRadius(peak: number) {
  const level = clamp((peak - 0.04) / 0.96);
  return 1.8 + 5.4 * Math.log1p(4 * level) / Math.log(5);
}

export function followPeakEnvelope(previous: number, target: number, dt: number, attack = 0.025, release = 0.6) {
  const from = clamp(previous), to = clamp(target);
  const tau = Math.max(0.001, to > from ? attack : release);
  const coefficient = 1 - Math.exp(-Math.max(0, dt) / tau);
  return from + (to - from) * coefficient;
}

/** Causal preprocessing makes pause, seeking and frame rate produce the same result. */
export function attackReleaseSpectrum(spectrum: AudioSpectrum | undefined, duration: number): AudioSpectrum | undefined {
  if (!spectrum?.peaks?.length || spectrum.status !== "ready" || !Number.isFinite(duration) || duration <= 0) return spectrum;
  const dt = duration / Math.max(1, spectrum.peaks.length - 1);
  let previous = spectrum.peaks[0];
  return { ...spectrum, peaks: spectrum.peaks.map((target, i) => {
    previous = i === 0 ? clamp(target) : followPeakEnvelope(previous, target, dt);
    return previous;
  }) };
}

/** Exaggerate spectral shape independently from the compressed outer radius. */
export function expressiveBloomPoints(frame: SpectralFrame, diameterPeak = frame.peak): StudyContourPoint[] {
  const [low, mid, high] = frame.bands;
  const aspect = Math.exp((low - high) * 0.38);
  const raw = Array.from({ length: 48 }, (_, i) => {
    const angle = i / 48 * Math.PI * 2;
    const shape = Math.max(0.62, Math.min(1.38, 1 +
      (low - mid) * Math.cos(angle * 2) * 0.3 +
      (mid - high) * Math.sin(angle * 3) * 0.35 +
      (high - low) * Math.cos(angle * 4) * 0.18));
    return { x: Math.cos(angle) * shape * aspect, y: Math.sin(angle) * shape / aspect };
  });
  const extent = Math.max(...raw.map(point => Math.hypot(point.x, point.y)));
  const radius = compressedBloomRadius(diameterPeak);
  const centerY = 13.2 - (radius - 1.8) * 0.22;
  return raw.map(point => ({ x: 12 + point.x / extent * radius,
    y: centerY + point.y / extent * radius, pointed: false }));
}

/** Same spectral bloom, with an optional fixed lower edge for upward growth. */
export function spectralBloomPoints(frame: SpectralFrame, bottomAnchored = false): number[][] {
  const points = Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    const radius = Math.min(10.3, 7 + frame.peak * 2.4 + frame.bands.reduce((sum, band, axis) =>
      sum + band * Math.cos(angle * (axis + 2)) * 0.9, 0));
    const scale = quietBloomScale(frame.peak);
    return [12 + Math.cos(angle) * radius * scale, 12 + Math.sin(angle) * radius * scale];
  });
  if (!bottomAnchored) return points;
  const lowerEdge = Math.max(...points.map(point => point[1]));
  return points.map(([x, y]) => [12 + (x - 12) * 0.8, 21.2 + (y - lowerEdge) * 0.9]);
}

/** Each band fills a share of the remaining space, so stacked responses stay bounded. */
export function bandBloomExpansion(bands: Bands) {
  const [bass, mids, treble] = bands.map(clamp);
  return {
    width: 1 - (1 - bass) * (1 - mids * 0.55) * (1 - treble * 0.15),
    height: 1 - (1 - bass * 0.25) * (1 - mids * 0.55) * (1 - treble),
  };
}

/** Preserve spectral lobes, but let frequency bands independently set the two axes. */
export function bandDrivenBloomPoints(frame: SpectralFrame): number[][] {
  const energy = (quietBloomScale(frame.peak) - 0.17) / 0.83;
  const expansion = bandBloomExpansion(frame.bands.map(band => clamp(band) * energy) as Bands);
  const points = spectralBloomPoints(frame);
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const width = 2.4 + expansion.width * 17.6, height = 2.4 + expansion.height * 17.6;
  return points.map(([x, y]) => [12 + ((x - left) / (right - left) - 0.5) * width,
    21.2 - (bottom - y) / (bottom - top) * height]);
}
