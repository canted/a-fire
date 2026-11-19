import type { ReactNode } from "react";
import type { useAudioSeekControl } from "../../hooks/useAudioSeekControl";
export type AudioTimelineViewportProps = {
  full?: boolean;
  disabled?: boolean;
  position: number; duration: number; onSeek: (seconds: number) => void; onInteract: () => void;
  reducedMotion: boolean; control: ReturnType<typeof useAudioSeekControl>;
  children: (width: number, viewportWidth: number) => ReactNode;
};

export type AudioTimelineAnnotations = ReactNode | ((viewportWidth: number, worldWidth: number) => ReactNode);
