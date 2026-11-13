import { analyzeSpectralSummary } from "../../src/lib/spectralWaveform";

self.onmessage = (event: MessageEvent<{ channels: Float32Array[]; sampleRate: number; boundaries?: number[] }>) => {
  try {
    const { channels, sampleRate, boundaries } = event.data;
    const summary = analyzeSpectralSummary(channels, sampleRate, boundaries);
    self.postMessage({ summary }, { transfer: [summary.powers.buffer, summary.peaks.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Spectral analysis failed." });
  }
};
