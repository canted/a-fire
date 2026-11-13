import { AUDIO_SPECTRUM_VERSION, type AudioSpectrum } from "../../../types/audio-spectrum";
import type { SpectralFrame, Bands } from "./spectralWaveform";

const clamp = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
/** Read the existing paired analysis at playback time; never invent live FFT data. */
export function sampleNowPlayingSpectrum(spectrum: AudioSpectrum | undefined, seconds: number, duration: number): SpectralFrame {
  if (spectrum?.version !== AUDIO_SPECTRUM_VERSION || spectrum.status !== "ready" ||
      !spectrum.peaks?.length || spectrum.peaks.length !== spectrum.bands?.length ||
      !Number.isFinite(duration) || duration <= 0) return { peak: 0, bands: [0, 0, 0] };
  const frame = clamp(seconds / duration) * (spectrum.peaks.length - 1);
  const left = Math.floor(frame), right = Math.min(left + 1, spectrum.peaks.length - 1);
  const mix = (a: number, b: number) => clamp(a) + (clamp(b) - clamp(a)) * (frame - left);
  return { peak: mix(spectrum.peaks[left], spectrum.peaks[right]),
    bands: [0, 1, 2].map(band => mix(spectrum.bands![left][band], spectrum.bands![right][band])) as Bands };
}

