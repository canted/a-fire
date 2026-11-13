import { Modal, type ModalProps } from "react-native";

/** Platform host for PopupMenu. Native guide interaction remains deferred. */
export function PopupSurface({ nonmodal: _nonmodal, ...props }: ModalProps & { nonmodal?: boolean }) {
  return <Modal {...props} />;
}
