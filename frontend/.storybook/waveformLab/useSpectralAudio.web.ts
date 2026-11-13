import { useMemo } from "react";
import useSWR from "swr";
import { bandsFromSummary, type SpectralSummary } from "../../src/lib/spectralWaveform";
export type SpectralSource = { id: string; title: string; url: string };
async function analyzeSource(url: string): Promise<SpectralSummary> {
  let bytes: ArrayBuffer;
  {
    const response = await fetch(url);
    if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
      throw new Error("Recording unavailable. Check the Storybook audio fixture and retry analysis.");
    }
    bytes = await response.arrayBuffer();
  }
  const context = new OfflineAudioContext(1, 1, 22050);
  const buffer = await context.decodeAudioData(bytes);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./spectralWaveform.worker.ts", import.meta.url), { type: "module" });
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error("Audio analysis timed out. Retry the recording."));
    }, 120_000);
    const finish = () => { clearTimeout(timeout); worker.terminate(); };
    worker.onmessage = (event: MessageEvent<{ summary?: SpectralSummary; error?: string }>) => {
      finish();
      if (event.data.summary) resolve(event.data.summary);
      else reject(new Error(event.data.error ?? "Audio analysis failed."));
    };
    worker.onerror = () => { finish(); reject(new Error("Audio analysis failed. Retry the recording.")); };
    // Transfer the decoded buffers themselves. Neither SWR nor this thread keeps PCM copies.
    try {
      worker.postMessage({ channels, sampleRate: buffer.sampleRate }, channels.map(channel => channel.buffer));
    } catch (error) { finish(); reject(error); }
  });
}


let queue: Promise<unknown> = Promise.resolve();
function loadSummary([, url]: [string, string]) {
 const job = queue.then(() => analyzeSource(url));
 queue = job.catch(() => undefined);
 return job;
}
export function useSpectralAudio(source: SpectralSource | undefined, bassEnd: number, midsEnd: number) {
  const query = useSWR(source ? ["waveform-lab-summary-v1", source.url] : null, loadSummary, {
    revalidateOnFocus: false, revalidateOnReconnect: false, revalidateIfStale: false, shouldRetryOnError: false,
    // Summaries are immutable; avoid deep comparisons of large typed arrays.
    compare: (previous, next) => previous === next,
  });
  const data = useMemo(() => {
    if (!query.data) return undefined;
    return bandsFromSummary(query.data, bassEnd, midsEnd);
  }, [query.data, bassEnd, midsEnd]);
  return {
    data,
    error: query.error,
    isLoading: Boolean(source) && !query.data && !query.error,
    isRefreshing: Boolean(query.data) && query.isValidating,
    // SWR exposes retry failures through query.error; avoid an unhandled UI promise.
    retry: () => query.mutate().catch(() => undefined),
  };
}
