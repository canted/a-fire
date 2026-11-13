import type { ComponentPropsWithRef, ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { tokens } from "../styles/tokens";

/** One scale owns the icon/name ratio, line height and internal spacing. */
export const identitySizes = {
  compact: { fontSize: 12, iconSize: 16, gap: 4 },
  small: { fontSize: 15, iconSize: 20, gap: 6 },
  standard: { fontSize: 18, iconSize: 24, gap: 8 },
  navigation: { fontSize: 21, iconSize: 28, gap: 8 },
  heading: { fontSize: 24, iconSize: 32, gap: 10 },
} as const;
export type IdentitySize = keyof typeof identitySizes;

export type ObjectNameProps = ComponentPropsWithRef<typeof Text> & {
  size?: IdentitySize;
  /** People use bold; Rooms, Projects and Notes use semibold. */
  weight?: "semibold" | "bold";
};

/** Wrapping, colour and semantics remain contextual; type geometry comes from the size. */
export function ObjectName({
  size = "standard",
  weight = "semibold",
  style,
  ...props
}: ObjectNameProps) {
  const metrics = identitySizes[size];
  return (
    <Text
      {...props}
      style={[
        styles.name,
        style,
        styles[weight],
        { fontSize: metrics.fontSize, lineHeight: metrics.iconSize },
      ]}
    />
  );
}

export type ObjectIdentityProps = Omit<ObjectNameProps, "style"> & {
  icon?: (size: number) => ReactNode;
  style?: StyleProp<ViewStyle>;
  nameStyle?: StyleProp<TextStyle>;
  supporting?: ReactNode;
};

/** Presentation only: the existing Button/Checkbox keeps interaction and focus. */
export function ObjectIdentity({
  icon,
  size = "standard",
  style,
  nameStyle,
  supporting,
  ...props
}: ObjectIdentityProps) {
  const metrics = identitySizes[size];
  return (
    <View
      testID={`object-identity-${size}`}
      style={[styles.identity, style, { gap: metrics.gap }]}
    >
      {icon && (
        <View
          style={{
            width: metrics.iconSize,
            height: metrics.iconSize,
            flexShrink: 0,
          }}
        >
          {icon(metrics.iconSize)}
        </View>
      )}
      <View style={styles.copy}>
        <ObjectName {...props} size={size} style={nameStyle} />
        {supporting}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: "row",
    alignItems: "flex-start",
    minWidth: 0,
    flexShrink: 1,
  },
  copy: { flexShrink: 1, minWidth: 0, gap: 2 },
  name: { color: tokens.ink, minWidth: 0, flexShrink: 1 },
  semibold: { fontFamily: "BarlowCondensedSemibold" },
  bold: { fontFamily: "BarlowCondensedBold" },
});
