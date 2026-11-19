import { lazy, Suspense, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
import { BandMeter, type BandMeterTreatment } from "./BandMeter";
import { Button } from "../../components/Button";
import { createColorCube, WAVEFORM_PALETTE } from "../../lib/spectralWaveform";
import type { AudioSpectrum } from "../../../../types/audio-spectrum";
import { attackReleaseSpectrum, audioOnlyFlamePoints, bandDrivenBloomPoints, carvedBloomPoints, expressiveBloomPoints, flameBloomPoints, sampleNowPlayingSpectrum, spectralBloomPoints, studyContourPath } from "./nowPlayingStudyModel";
import { tokens } from "../../styles/tokens";

const color = createColorCube(WAVEFORM_PALETTE);
const AudioAssetMediaViewer = lazy(() => import("./EntryMediaViewer").then(module => ({ default: module.AudioAssetMediaViewer })));
export type NowPlayingTreatment = "equalizer" | BandMeterTreatment | "trace" | "bloom" | "sculpted-bloom" | "flame" | "ember-flame" | "audio-flame" | "expressive-bloom" | "rising-bloom" | "band-bloom";
type Props = { treatment: NowPlayingTreatment; spectrum?: AudioSpectrum; position: number;
  duration: number; playing: boolean; reducedMotion: boolean; assetId: string; title: string; silent?: boolean; size?: 24 | 64 };

/** Experimental icon treatments. The production waveform remains AudioWaveform. */
export function NowPlayingStudyButton({ treatment, spectrum, position, duration, playing, reducedMotion, assetId, title, silent = false, size = 24 }: Props) {
  const [open, setOpen] = useState(false);
  // Reduced motion retains a recognizable, completely still spectral glyph.
  const time = reducedMotion ? duration / 2 : position;
  const frame = silent ? { peak: 0, bands: [0, 0, 0] as [number, number, number] } : sampleNowPlayingSpectrum(spectrum, time, duration);
  const tint = color(frame.bands);
  const envelope = useMemo(() => treatment === "expressive-bloom" ? attackReleaseSpectrum(spectrum, duration) : undefined,
    [treatment, spectrum, duration]);
  const envelopePeak = sampleNowPlayingSpectrum(envelope, time, duration).peak;
  const expressive = treatment === "expressive-bloom"
    ? studyContourPath(expressiveBloomPoints(frame, envelopePeak)) : "";

  // A playback-locked radial display, not a reconstruction of raw audio phase.
  const tail = treatment === "trace" ? Array.from({ length: 97 }, (_, i) => {
    const t = Math.max(0, time - (96 - i) * 2.8 / 96);
    const sample = sampleNowPlayingSpectrum(spectrum, t, duration);
    const phase = sample.peak > 0 ? t * Math.PI * 2 * 0.65 : 0;
    return { x: 12 + (6.7 + sample.peak * 3) * Math.sin(phase * 3 + sample.bands[0] * 0.7),
      y: 12 + (6.7 + sample.peak * 3) * Math.sin(phase * 2 + sample.bands[2] * 0.7),
      color: color(sample.bands) };
  }) : [];
  const points = treatment === "band-bloom" ? bandDrivenBloomPoints(frame) : spectralBloomPoints(frame, treatment === "rising-bloom");
  const midpoint = (a: number[], b: number[]) => `${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}`;
  const bloom = `M${midpoint(points[11], points[0])} ` + points.map((point, i) =>
    `Q${point.join(",")} ${midpoint(point, points[(i + 1) % 12])}`).join(" ") + " Z";
  const carvedPoints = treatment === "sculpted-bloom" ? carvedBloomPoints(frame) : [];
  const sculpted = studyContourPath(carvedPoints);
  const flame = treatment === "audio-flame" ? studyContourPath(audioOnlyFlamePoints(frame))
    : treatment === "flame" || treatment === "ember-flame"
    ? studyContourPath(flameBloomPoints(frame, time, treatment === "ember-flame")) : "";
  return <>
    <Button emphasis="bare" style={[styles.target, size === 64 && styles.detail]}
      accessibilityLabel={`${playing ? "Now playing" : "Audio paused"}: ${title}. Open media viewer`}
      onPress={() => setOpen(true)}>
      <View pointerEvents="none" style={!playing ? styles.paused : undefined}>
        {["equalizer", "joined", "uneven", "baseline", "five"].includes(treatment) ? <BandMeter frame={frame} size={size} treatment={treatment === "equalizer" ? undefined : treatment as BandMeterTreatment} /> : <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          {treatment === "trace" && <>
            {Array.from({ length: 12 }, (_, i) => <Polyline key={i}
              points={tail.slice(i * 8, i * 8 + 9).map(point => `${point.x},${point.y}`).join(" ")}
              fill="none" stroke={tail[i * 8 + 8].color} strokeWidth={1.1}
              opacity={0.22 + (i / 11) ** 1.6 * 0.78} strokeLinecap="round" strokeLinejoin="round" />)}
            <Circle cx={tail[96].x} cy={tail[96].y} r={1.2} fill={tint} stroke={tokens.ink} strokeWidth={0.6} />
          </>}
          {(treatment === "bloom" || treatment === "rising-bloom" || treatment === "band-bloom") && <Path d={bloom} fill={tint} stroke={tokens.ink} strokeWidth={0.8} />}
          {treatment === "sculpted-bloom" && <Path d={sculpted} fill={tint} stroke={tokens.ink} strokeWidth={0.8} strokeLinejoin="round" />}
          {expressive && <Path d={expressive} fill={tint} stroke={tokens.ink} strokeWidth={0.65} />}
          {flame && <Path d={flame} fill={tint} stroke={tokens.ink} strokeWidth={0.65} strokeLinejoin="round" />}
        </Svg>}
      </View>
    </Button>
    {open && <Suspense fallback={null}><AudioAssetMediaViewer assetId={assetId} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
const styles = StyleSheet.create({
  target: { width: 44, height: 44, minWidth: 44, minHeight: 44, padding: 0 },
  detail: { width: 76, height: 76, minWidth: 76, minHeight: 76 },
  paused: { opacity: 0.45 },
});
