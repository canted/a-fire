import { createContext, useContext, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Toast } from "./Toast";
import { layout } from "../styles/layout";
import { tokens } from "../styles/tokens";

const CompactAudio = createContext<ReactNode>(null);
export const useBottomToolbarAudio = () => useContext(CompactAudio);

export type BottomToolbarProps = {
  children?: ReactNode;
  audio?: ReactNode;
  presentation?: "actions" | "stacked" | "editing" | "compact";
  leadingAction?: ReactNode;
  trailingAction?: ReactNode;
  scrollToPresent?: ReactNode;
  audioToast?: { message?: string | null; onDismiss: () => void };
  toast?: { message?: string | null; onDismiss: () => void };
};

/** One composition owner for page actions, session audio and transient bottom controls.
 * Floating content never changes page geometry; the viewport shell owns device insets.
 */
export function BottomToolbar({ children, audio, presentation = "stacked", leadingAction,
  trailingAction, scrollToPresent, toast, audioToast }: BottomToolbarProps) {
  const player = presentation === "editing" ? null : audio;
  const actions = presentation === "actions" || (!children && Boolean(player));
  const notices = <>
    {player && audioToast?.message && <Toast {...audioToast} placement="toolbar" />}
    {toast?.message && <Toast {...toast} placement="toolbar" />}
    {scrollToPresent && <View style={styles.latest}>{scrollToPresent}</View>}
  </>;
  return <View pointerEvents="box-none" testID="bottom-toolbar" style={[styles.root, styles.edgeInsets]}>
    <View pointerEvents="box-none" style={styles.above}>
      {notices}
    </View>
    {actions ? <View pointerEvents="box-none" {...(Platform.OS === "web" ? { dataSet: { bottomActions: "true" } } : {})} style={[layout.content, styles.actions]}>
      {leadingAction && <View style={styles.action}>{leadingAction}</View>}
      <View style={styles.audio}>{player && <View style={styles.audioControl}>{player}</View>}</View>
      {trailingAction && <View style={styles.action}>{trailingAction}</View>}
    </View> : presentation === "stacked" && player ? <View style={[layout.content, styles.controls]}>
      {player}
      <View style={styles.controlContent}>{children}</View>
    </View> : <CompactAudio.Provider value={presentation === "compact" ? player : null}>{children}</CompactAudio.Provider>}
  </View>;
}
const styles = StyleSheet.create({
  root: { position: "relative" },
  // Feature rows keep layout.content; add only the excess over its page gutter.
  edgeInsets: { paddingHorizontal: tokens.toolbarInlineInset - tokens.gutter },
  above: { position: "absolute", bottom: "100%", left: 0, right: 0, gap: 8, paddingBottom: 8, zIndex: 4 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 12 },
  action: { flexShrink: 0 },
  audio: { flex: 1, minWidth: 0 },
  audioControl: { width: layout.appBarBack.width, height: layout.appBarBack.height, alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: tokens.surface },
  controls: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8 },
  controlContent: { flex: 1, minWidth: 0 },
  latest: { alignItems: "center" },
});
