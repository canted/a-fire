import Svg, { Path, Rect } from "react-native-svg";
import { createColorCube, WAVEFORM_PALETTE, type SpectralFrame } from "../../lib/spectralWaveform";
import { tokens } from "../../styles/tokens";
const color = createColorCube(WAVEFORM_PALETTE);
export type BandMeterTreatment = "joined" | "uneven" | "baseline" | "five";
/** Shared bass / mid / treble artwork for compact session playback. */
export function BandMeter({ frame, size = 24, treatment }: { frame: SpectralFrame; size?: number; treatment?: BandMeterTreatment }) {
  const fill = color(frame.bands);
  const energy = (i: number) => frame.peak * (0.2 + 0.8 * frame.bands[i % 3]);
  if (treatment === "joined") {
    const heights = [6, 10, 7].map((rest, i) => rest + energy(i) * (20 - rest));
    const top = heights.map((height, i) => `${i ? "L" : "M"}${3 + i * 6},${12 - height / 2} H${9 + i * 6}`).join(" ");
    const bottom = [...heights].reverse().map((height, i) => `L${21 - i * 6},${12 + height / 2} H${15 - i * 6}`).join(" ");
    return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d={`${top} ${bottom} Z`} fill={fill} stroke={tokens.ink} strokeWidth={0.65} strokeLinejoin="round" />
    </Svg>;
  }
  const count = treatment === "five" ? 5 : 3;
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {treatment === "baseline" && <Path d="M3 20 H21" stroke={fill} strokeWidth={2} strokeLinecap="round" />}
    {Array.from({ length: count }, (_, i) => {
      const rest = treatment === "uneven" ? [7, 12, 9][i] : treatment === "five" ? [5, 8, 12, 8, 5][i] : treatment === "baseline" ? [5, 9, 6][i] : 3;
      const height = rest + energy(i) * (20 - rest);
      return <Rect key={i} x={treatment === "five" ? 2 + i * 4.25 : 3 + i * 7} y={treatment === "baseline" ? 20 - height : (24 - height) / 2} width={treatment === "five" ? 2.75 : 4} height={height}
        rx={treatment === "baseline" ? 0.8 : 2} fill={fill} stroke={tokens.ink} strokeWidth={0.65} />;
    })}
  </Svg>;
}
