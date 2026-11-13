import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { tokens } from "../styles/tokens";
export function Checkbox({
  label,
  checked,
  disabled,
  onChange,
  children,
  accessibilityRole = "checkbox",
  onKeyDown,
  ref,
  style,
}: {
  label: string;
  children?: ReactNode;
  accessibilityRole?: "checkbox" | "radio";
  onKeyDown?: ComponentProps<typeof Button>["onKeyDown"];
  ref?: ComponentProps<typeof Button>["ref"];
  style?: ComponentProps<typeof Button>["style"];
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Button
      emphasis="bare"
      ref={ref}
      onKeyDown={onKeyDown}
      accessibilityRole={accessibilityRole}
      checked={checked}
      disabled={disabled}
      accessibilityLabel={label}
      style={[styles.row, style]}
      onPress={() => onChange(!checked)}
    >
      <View style={[styles.box, checked && styles.checked]}>
        {checked && <Icon name="checkBold" size={12} color={tokens.paper} />}
      </View>
      {children ?? <Text style={styles.label}>{label}</Text>}
    </Button>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: 8,
    paddingHorizontal: 0,
  },
  box: {
    width: 16,
    height: 16,
    borderWidth: 1,
    borderColor: tokens.ink,
    borderRadius: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checked: { backgroundColor: tokens.ink },
  label: { fontFamily: "Lato", fontSize: 16, color: tokens.ink, flexShrink: 1 },
});
