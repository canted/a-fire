import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Modal, type ModalProps } from "react-native";

/** PopupMenu's nonmodal host leaves the Room interactive. */
export function PopupSurface({ nonmodal, ...props }: ModalProps & { nonmodal?: boolean }) {
  const dismiss = useRef(props.onRequestClose);
  dismiss.current = props.onRequestClose;
  useEffect(() => {
    if (!nonmodal || !props.visible) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      dismiss.current?.(event as never);
    };
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("keydown", escape, true);
    };
  }, [nonmodal, props.visible]);
  if (!nonmodal) return <Modal {...props} />;
  if (!props.visible) return null;
  return createPortal(<div style={{ position: "fixed", inset: 0, zIndex: 1000, pointerEvents: "none" }}>{props.children}</div>, document.body);
}
