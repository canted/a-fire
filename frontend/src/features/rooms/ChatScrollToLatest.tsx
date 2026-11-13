import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

/** The existing toolbar action expands in place when arrivals are below the reader. */
export function ChatScrollToLatest({ newMessages, onPress }: { newMessages: boolean; onPress: () => void }) {
  const reducedMotion = useReducedMotion();
  const [labelWidth, setLabelWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: newMessages && labelWidth > 0 ? 1 : 0,
      duration: reducedMotion ? 0 : 220,
      easing: Easing.out(Easing.cubic),
      // Width changes require the layout driver on both platforms.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [newMessages, labelWidth, progress, reducedMotion]);
  const expandedWidth = labelWidth + 54;
  return <View>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.measure}>
      <Text numberOfLines={1} style={layout.text} onLayout={event => setLabelWidth(event.nativeEvent.layout.width)}>New messages</Text>
    </View>
    <Animated.View style={{ width: progress.interpolate({ inputRange: [0, 1], outputRange: [44, expandedWidth] }) }}>
      <Button accessibilityLabel={newMessages ? "New messages. Scroll to bottom" : "Scroll to bottom"}
        emphasis="outline" shape="pill" size="md" style={styles.button} onPress={onPress}>
        <Animated.View style={[styles.contents, { width: expandedWidth - 8, right: progress.interpolate({ inputRange: [0, 1], outputRange: [4, 12] }) }]}>
          <Animated.View style={{ opacity: progress }}>
            <Text numberOfLines={1} accessibilityLiveRegion="polite" style={[layout.text, { width: labelWidth }]}>{newMessages ? "New messages" : ""}</Text>
          </Animated.View>
          <Icon name="arrowDown" size={22} />
        </Animated.View>
      </Button>
    </Animated.View>
  </View>;
}
const styles = StyleSheet.create({
  measure: { position: "absolute", left: "50%", marginLeft: -140, width: 280, alignItems: "flex-start", opacity: 0 },
  button: { width: "100%", backgroundColor: tokens.surface, overflow: "hidden" },
  contents: { position: "absolute", flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 8 },
});
