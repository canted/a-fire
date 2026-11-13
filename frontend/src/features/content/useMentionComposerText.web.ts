import { useLayoutEffect, useRef, type RefObject } from "react";
import type { TextInput } from "react-native";

/** Keep draft persistence out of the browser's typing/selection feedback loop. */
export function useMentionComposerText(
  text: string,
  input: RefObject<TextInput | null>,
  cursor: { start: number; end: number } | undefined,
  onChangeText: (text: string) => void,
) {
  const seed = useRef(text);
  const previousText = useRef(text);
  useLayoutEffect(() => {
    if (previousText.current === text) return;
    previousText.current = text;
    const field = input.current as unknown as HTMLTextAreaElement | null;
    // Local typing already changed the DOM. Only external draft changes (send,
    // restore, mention insertion) may write it; equal echoes never reset a caret.
    if (field && field.value !== text) {
      field.value = text;
      if (cursor) field.setSelectionRange(cursor.start, cursor.end);
    }
  }, [text, input, cursor]);
  return { defaultValue: seed.current, onChangeText };
}
