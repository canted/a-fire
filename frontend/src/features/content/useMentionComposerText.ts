import { useLayoutEffect, useRef, type RefObject } from "react";
import type { TextInput } from "react-native";

/** Native prediction owns typing; project only external draft changes. */
export function useMentionComposerText(
  text: string,
  _input: RefObject<TextInput | null>,
  _cursor: { start: number; end: number } | undefined,
  onChangeText: (text: string) => void,
) {
  const nativeText = useRef(text);
  const nativeSeed = useRef(text);
  const projectedText = nativeText.current === text ? undefined : text;
  useLayoutEffect(() => {
    if (nativeText.current !== text) nativeSeed.current = text;
    nativeText.current = text;
  }, [text]);
  return {
    defaultValue: projectedText ?? nativeSeed.current,
    value: projectedText,
    onChangeText: (next: string) => {
      nativeText.current = next;
      onChangeText(next);
    },
  };
}
