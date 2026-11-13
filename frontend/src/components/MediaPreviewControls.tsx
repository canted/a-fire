import { Button } from "./Button";
import { Icon } from "./Icon";
import { tokens } from "../styles/tokens";
import { View } from "react-native";

/** Native adapter of the existing MediaPlayControl geometry and action contract. */
export function MediaPlayControl({
  label,
  playing,
  onPress,
  disabled,
  size = "regular",
  background = tokens.ink,
  foreground = tokens.paper,
  presentationOnly = false,
}: {
  playing: boolean;
  disabled?: boolean;
  size?: "inline" | "small" | "compact" | "regular" | "large";
  background?: string;
  foreground?: string;
} & (
  | { presentationOnly: true; label?: never; onPress?: never }
  | { presentationOnly?: false; label: string; onPress: () => void }
)) {
  const diameter = { inline: 16, small: 24, compact: 32, regular: 48, large: 64 }[size];
  const geometry = {
    width: diameter,
    height: diameter,
    minHeight: diameter,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: diameter / 2,
  };
  const glyph = (
    <Icon
      name={playing ? "pause" : "play"}
      size={(diameter * 7) / 12}
      color={foreground}
    />
  );
  if (presentationOnly)
    return (
      <View
        pointerEvents="none"
        aria-hidden
        style={{
          ...geometry,
          backgroundColor: background,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {glyph}
      </View>
    );
  return (
    <Button
      accessibilityLabel={label}
      hitSlop={size === "small" ? 10 : undefined}
      disabled={disabled}
      color={background}
      onPress={onPress!}
      style={geometry}
    >
      {glyph}
    </Button>
  );
}
