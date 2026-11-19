import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import type { AudioTimelineViewportProps } from "./AudioTimelineViewport.types";
export function AudioTimelineViewport({ full = false, disabled = false, position, duration, onSeek, onInteract, control, children }: AudioTimelineViewportProps) {
  const scroll = useRef<ScrollView>(null), dragging = useRef(false);
  const [width, setWidth] = useState(320);
  const scale = width / Math.max(0.001, full ? duration || 10 : Math.min(10, duration || 10));
  useEffect(() => { if (!dragging.current) scroll.current?.scrollTo({ x: full ? 0 : position * scale, animated: false }); }, [position, scale, full]);
  return <ScrollView ref={scroll} horizontal scrollEnabled={!full && !disabled} showsHorizontalScrollIndicator={false} decelerationRate="normal"
    accessibilityRole={control.accessibilityRole} accessibilityLabel={control.accessibilityLabel} accessibilityValue={control.accessibilityValue}
    accessibilityState={{ disabled }} accessibilityActions={disabled ? [] : control.accessibilityActions} onAccessibilityAction={disabled ? undefined : control.onAccessibilityAction}
    onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ marginTop: -10 }} contentContainerStyle={{ paddingHorizontal: full ? 0 : width / 2, paddingTop: 10 }}
    onTouchEnd={event => { if (full && !disabled) { onSeek(Math.max(0, Math.min(duration, event.nativeEvent.locationX / width * duration))); } }}
    onScrollBeginDrag={() => { dragging.current = true; onInteract(); }} onMomentumScrollBegin={() => { dragging.current = true; }} onMomentumScrollEnd={() => { dragging.current = false; }}
    onScrollEndDrag={() => { dragging.current = false; }} onScroll={event => { if (!disabled && dragging.current) onSeek(Math.max(0, Math.min(duration, event.nativeEvent.contentOffset.x / scale))); }} scrollEventThrottle={16}>
    <View style={{ width: duration * scale }}>{children(duration * scale, width)}</View>
  </ScrollView>;
}
