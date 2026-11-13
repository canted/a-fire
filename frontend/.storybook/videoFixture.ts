// Audio stories import MediaPlayers without loading Expo's native video runtime.
// Video playback acceptance belongs to the real application.
export function useVideoPlayer(): never {
  throw new Error("Video playback requires the real Expo application in this story.");
}
export function VideoView(): never {
  throw new Error("Video playback requires the real Expo application in this story.");
}
