import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Modal, type ModalProps } from "react-native";

/** PopupMenu's nonmodal host leaves the Room interactive and owns outside dismissal. */
export function PopupSurface({ nonmodal, ...props }: ModalProps & { nonmodal?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const dismiss = useRef(props.onRequestClose);
  dismiss.current = props.onRequestClose;
  useEffect(() => {
    if (!nonmodal || !props.visible) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) dismiss.current?.(event as never);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      dismiss.current?.(event as never);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [nonmodal, props.visible]);
  if (!nonmodal) return <Modal {...props} />;
  if (!props.visible) return null;
  return createPortal(<div ref={root} style={{ position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "none" }}>{props.children}</div>, document.body);
}
