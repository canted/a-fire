import { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { tokens } from "../styles/tokens";

/** Shared notices float without shifting content; status notices persist until their source clears. */
export function Toast({ message, onDismiss, placement = "overlay" }: { message?: string | null; onDismiss?: () => void; placement?: "overlay" | "toolbar" | "top" }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const transient = Boolean(onDismiss);
  useEffect(() => {
    if (!message || !transient) return;
    const timer = setTimeout(() => dismiss.current?.(), 6000);
    return () => clearTimeout(timer);
  }, [message, transient]);
  if (!message) return null;
  return <View pointerEvents={onDismiss ? "box-none" : "none"} style={placement === "toolbar" ? styles.inline : placement === "top" ? styles.top : styles.position}>
    <View style={[styles.toast, placement === "top" && styles.pill]}>
      <Text accessibilityLiveRegion="polite" style={styles.text}>{message}</Text>
      {onDismiss && <Button emphasis="ghost" accessibilityLabel="Dismiss notice" onPress={onDismiss}><Icon name="x" size={16} /></Button>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  top: { position: "absolute", top: 8, left: 56, right: 56, alignItems: "center", zIndex: 2 },
  pill: { maxWidth: "100%", borderRadius: 999, borderWidth: 1, borderColor: tokens.inkMuted, boxShadow: "none", paddingLeft: 12, paddingRight: 12, paddingVertical: 6, backgroundColor: tokens.surface },
  inline: { paddingHorizontal: 12, alignItems: "center" },
  position: { position: "absolute", bottom: 112, left: 12, right: 12, alignItems: "center", zIndex: 100 },
  toast: { flexDirection: "row", alignItems: "center", maxWidth: 560, paddingLeft: 16, backgroundColor: tokens.raisedSurface, borderRadius: 12, boxShadow: "0 3px 12px rgba(26,37,39,0.15)" },
  text: { flexShrink: 1, fontFamily: "Lato", fontSize: 14, color: tokens.ink },
});
