import { useIsFocused } from "expo-router/react-navigation";
import { registerPageSurface } from "../lib/pageSurface";
import { useAudioPlayback } from "../hooks/useAudioPlayback";
import { AudioPlayerWidget } from "../features/content/AudioPlayerWidget";
import {
  ViewportToolbarProvider,
  ViewportToolbarHost,
} from "./ViewportToolbar";
import {
  useEffect,
  useState,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
} from "react";
import { acquireDocumentScrollLock } from "../lib/documentScrollLock";
import { useViewportGeometry } from "../hooks/useViewportGeometry";
import { tokens } from "../styles/tokens";
import "../styles/tokens.css";
import styles from "./ViewportShell.module.css";
export function ViewportShell({
  children,
  suppressAudioPlayer = false,
  suppressToolbar = false,
  surface = tokens.surface,
  toolbarSurface,
  entryPage = false,
  className,
}: {
  children: ReactNode;
  suppressAudioPlayer?: boolean;
  suppressToolbar?: boolean;
  surface?: string;
  toolbarSurface?: string;
  entryPage?: boolean;
  className?: string;
}) {
  const focused = useIsFocused();
  const playback = useAudioPlayback();
  const [dismissedError, setDismissedError] = useState<string>();
  const errorKey = playback.error ? `${playback.targetId}:${playback.error}` : undefined;
  useEffect(() => { if (!playback.error) setDismissedError(undefined); }, [playback.error]);
  useLayoutEffect(
    () => (focused ? registerPageSurface(surface, tokens.ink) : undefined),
    [focused, surface],
  );
  const viewport = useViewportGeometry();
  useEffect(() => acquireDocumentScrollLock(document, window), []);
  return (
    <ViewportToolbarProvider>
      <div
        data-entry-page={entryPage || undefined}
        data-keyboard-open={viewport.keyboardOpen || undefined}
        className={[styles.shell, className].filter(Boolean).join(" ")}
        style={
          {
            "--room-surface": surface,
            "--toolbar-surface": toolbarSurface ?? surface,
            height: viewport.height || "100dvh",
            transform: `translateY(${viewport.offsetTop}px)`,
          } as CSSProperties
        }
        data-visual-viewport-scrollable="true"
      >
        {children}
        <div className={styles.dock}>
          <ViewportToolbarHost suppressToolbar={suppressToolbar}
            audioToast={!suppressAudioPlayer && errorKey && errorKey !== dismissedError
              ? { message: playback.error, onDismiss: () => setDismissedError(errorKey) } : undefined}
            audio={!suppressAudioPlayer && playback.targetId ? <AudioPlayerWidget /> : null} />
        </div>
      </div>
    </ViewportToolbarProvider>
  );
}
