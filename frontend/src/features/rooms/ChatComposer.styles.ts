import { styles as mentionStyles } from "../content/MentionComposerInput.styles";
import { StyleSheet } from "react-native";
import { tokens } from "../../styles/tokens";
export const styles = StyleSheet.create({
  input: mentionStyles.pillInput,
  retry: { fontFamily: "LatoBold", fontSize: 12, color: tokens.ink },
  sendSlot: mentionStyles.sendSlot,
  sendCircle: mentionStyles.sendCircle,
  inactiveArrow: mentionStyles.inactiveArrow,
  send: mentionStyles.send,
});
