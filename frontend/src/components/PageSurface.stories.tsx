import { useState } from "react";
import { Text, View } from "react-native";
import { ViewportShell } from "./ViewportShell";
import { PageScrollView } from "./PageScrollView";
import { Input } from "./Input";
import { Button } from "./Button";
import { layout } from "../styles/layout";
import { tokens } from "../styles/tokens";

export default { title: "Expo/Appearance/Page edges" };
/** Uses the real shell and scroll owner; the theme toolbar also tests light mode. */
export function SurfaceChanges() {
  const [raised, setRaised] = useState(false);
  const surface = raised ? tokens.raisedSurface : tokens.surface;
  return (
    <ViewportShell surface={surface} suppressAudioPlayer>
      <View
        style={[layout.content, layout.appBar, { backgroundColor: surface }]}
      >
        <Text accessibilityRole="header" style={layout.appBarTitle}>
          {raised ? "Room settings" : "Home / Room"}
        </Text>
        <Button emphasis="outline" onPress={() => setRaised((value) => !value)}>
          Change surface
        </Button>
      </View>
      <PageScrollView
        accessibilityLabel="Edge-to-edge page"
        contentContainerStyle={{ paddingTop: 16, gap: 16 }}
      >
        <Text style={layout.text}>
          The status area and browser theme color follow this header. Scroll to
          the last line: the scrollport reaches the bottom, with safe content
          clearance inside it.
        </Text>
        <Input
          accessibilityLabel="Keyboard check"
          placeholder="Focus to check keyboard resize"
        />
        {Array.from({ length: 24 }, (_, index) => (
          <Text key={index} style={layout.text}>
            Line {index + 1}: page content remains independently scrollable.
          </Text>
        ))}
        <Text style={layout.text}>
          Last line — clear of the home indicator and rounded corners.
        </Text>
      </PageScrollView>
    </ViewportShell>
  );
}
