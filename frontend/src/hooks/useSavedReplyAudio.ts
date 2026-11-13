import { useMediaAsset } from "./useMediaSource";
import { useAudioSpectrum } from "./useAudioSpectrum";
import { useAudioPlayback } from "./useAudioPlayback";
import type { TiptapNode } from "../lib/tiptap";
import type { SavedReplyInlineAudio } from "../features/projects/SavedReplyInlinePreview";

/** A compact presentation adapter for the existing authorized asset reads and session player. */
export function useSavedReplyAudio(node?: TiptapNode): SavedReplyInlineAudio | undefined {
  const id = node?.attrs?.audioAssetId;
  const valid = /^\d+$/.test(String(id));
  const asset = useMediaAsset("audio", valid ? id : undefined);
  const spectrum = useAudioSpectrum(valid ? Number(id) : undefined, asset.data?.spectrum);
  const playback = useAudioPlayback();
  if (!valid) return undefined;
  const current = playback.targetId === String(id);
  const playing = current && playback.playing;
  const processing = asset.data && ["pending", "processing", "uploading"].includes(asset.data.processing_status);
  const failed = Boolean(asset.error || asset.data?.processing_status === "failed" || (current && playback.error));
  const status = failed ? "Retry" : (!asset.data || (current && playback.loading)) ? "Loading" : processing ? "Processing" : undefined;
  return {
    duration: current && playback.duration > 0 ? playback.duration : (asset.data?.duration_ms ?? 0) / 1000,
    position: current ? playback.position : 0,
    playing,
    spectrum: spectrum.data,
    disabled: !failed && (!asset.data || Boolean(processing) || (current && playback.loading)),
    status,
    onToggle: () => {
      if (asset.error || asset.data?.processing_status === "failed") { void asset.mutate(); return; }
      if (!asset.data || processing || (current && playback.loading)) return;
      if (playing) { playback.pause(); return; }
      void playback.play(String(id), {
        audioNodeId: typeof node?.attrs?.nodeId === "string" ? node.attrs.nodeId : undefined,
        startAt: current ? playback.position : undefined,
      });
    },
  };
}
