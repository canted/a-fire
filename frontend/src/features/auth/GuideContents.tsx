import { Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { tokens } from "../../styles/tokens";

/** Shared content and controls for contextual onboarding panels. */
export function GuideContents({ index, count, body, onClose, onBack, onNext }: {
  index: number; count: number; body: string;
  onClose: () => void; onBack: () => void; onNext: () => void;
}) {
  return (
        <View style={{ padding: 12, paddingTop: 0, gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ backgroundColor: "rgba(94, 62, 0, 0.16)", borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
              <Text accessibilityLiveRegion="polite" accessibilityLabel={`Step ${index + 1} of ${count}`} style={{ color: "#322105", fontFamily: "Lato", fontSize: 12, lineHeight: 16 }}>{index + 1} of {count}</Text>
            </View>
            <Button size="icon" emphasis="bare" accessibilityLabel="Close guide" onPress={onClose}>
              <Icon name="x" size={18} color={tokens.artworkInk} />
            </Button>
          </View>
          <Text style={{ color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16, lineHeight: 24 }}>{body}</Text>
          <View style={{ flexDirection: "row", gap: 24, marginTop: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
            <Button color={tokens.artworkInk} emphasis="link" onPress={onClose}>I’ll explore</Button>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center", marginLeft: "auto" }}>
              {index > 0 && <Button color={tokens.artworkInk} emphasis="link" onPress={onBack}>Back</Button>}
              <Button color={tokens.artworkInk} emphasis="outline" onPress={onNext}>{index + 1 === count ? "Done" : "Next"}</Button>
            </View>
          </View>
        </View>
  );
}
