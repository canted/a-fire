import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { PopupMenu } from "../../components/PopupMenu";
import { tokens } from "../../styles/tokens";

/** Shared first-visit explanation; the screen retains navigation and acknowledgement. */
export function ProjectIntroduction({ open, onClose, onTour }: {
  open: boolean;
  onClose: () => void;
  onTour?: () => void;
}) {
  return <PopupMenu mode="welcome" open={open} title="A space for your work" width={358} actions={[]} onClose={onClose}>
    <View style={styles.content}>
      <Text style={styles.body}>Collect your work and see how it develops. Projects live outside Rooms and are private to their participants. Share pieces with a Room to help others follow your progress.</Text>
      <View style={styles.actions}>
        <Button color={tokens.artworkInk} emphasis="link" onPress={onClose}>I’ll explore</Button>
        {onTour && <Button color={tokens.artworkInk} emphasis="outline" onPress={onTour}>Show me around</Button>}
      </View>
    </View>
  </PopupMenu>;
}
const styles = StyleSheet.create({
  content: { padding: 12, gap: 20 },
  body: { fontFamily: "Lato", fontSize: 16, lineHeight: 24, color: tokens.artworkInk },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" },
});
