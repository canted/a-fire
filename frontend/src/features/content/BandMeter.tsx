import Svg, { Rect } from "react-native-svg";
import { createColorCube, WAVEFORM_PALETTE, type SpectralFrame } from "../../lib/spectralWaveform";
import { tokens } from "../../styles/tokens";
const color = createColorCube(WAVEFORM_PALETTE);
/** Shared bass / mid / treble artwork for compact session playback. */
export function BandMeter({ frame, size = 24 }: { frame: SpectralFrame; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    {frame.bands.map((band, i) => {
      const height = 3 + frame.peak * (0.2 + 0.8 * band) * 17;
      return <Rect key={i} x={3 + i * 7} y={(24 - height) / 2} width={4} height={height}
        rx={2} fill={color(frame.bands)} stroke={tokens.ink} strokeWidth={0.65} />;
    })}
  </Svg>;
}
