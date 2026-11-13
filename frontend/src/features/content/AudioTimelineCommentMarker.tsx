import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { UserAvatar } from "../../components/UserAvatar";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { tokens } from "../../styles/tokens";

/** One timeline marker expands in place; the existing button retains its action and focus. */
export function AudioTimelineCommentMarker({ expanded, previewWidth, text, username, avatarUrl, label, selected, hitSlop, onPress, anchor }: {
  expanded: boolean; previewWidth: number; text: string; username: string; avatarUrl?: string | null;
  label: string; selected: boolean; hitSlop: number; onPress: () => void; anchor: (view: View | null) => void;
}) {
  const reduced = useReducedMotion();
  const expansion = useRef(new Animated.Value(0)).current;
  const [present, setPresent] = useState(expanded);
  useEffect(() => {
    let active = true;
    if (expanded) setPresent(true);
    // Retain the copy until retraction finishes, so the visible pill closes too.
    // Only an absolutely positioned marker changes width; waveform geometry stays fixed.
    const animation = Animated.timing(expansion, { toValue: expanded ? 1 : 0, duration: reduced ? 0 : expanded ? 200 : 190,
      easing: expanded ? Easing.out(Easing.cubic) : Easing.inOut(Easing.quad), useNativeDriver: false });
    animation.start(({ finished }) => {
      if (active && finished && !expanded) setPresent(false);
    });
    return () => { active = false; animation.stop(); };
  }, [expanded, reduced, expansion]);
  return <Animated.View style={{ width: expansion.interpolate({ inputRange: [0, 1], outputRange: [20, previewWidth] }) }}>
    <Button ref={anchor} size="icon" emphasis="bare" hitSlop={hitSlop} style={styles.target}
      accessibilityLabel={label} selected={selected} onPress={onPress}>
      <View style={[styles.pin, selected && styles.selected]}>
        <UserAvatar username={username} avatarUrl={avatarUrl} size={14} />
        {present && <Text testID="audio-comment-preview" numberOfLines={1} ellipsizeMode="tail" style={styles.preview}>{text}</Text>}
      </View>
    </Button>
  </Animated.View>;
}
const styles = StyleSheet.create({
  target: { width: "100%", minWidth: 20, height: 20, minHeight: 20, alignItems: "stretch", paddingHorizontal: 0, paddingVertical: 0 },
  pin: { height: 20, paddingHorizontal: 2, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 10,
    backgroundColor: tokens.raisedSurface, borderWidth: 1, borderColor: tokens.border, overflow: "hidden" },
  selected: { borderColor: tokens.focus },
  preview: { flex: 1, minWidth: 0, fontFamily: "Lato", fontSize: 12, lineHeight: 16, color: tokens.ink, paddingRight: 4 },
});
