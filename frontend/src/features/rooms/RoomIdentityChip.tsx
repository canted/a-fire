import type { ReactNode } from "react";
import { UserAvatar } from "../../components/UserAvatar";
import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { RoomIcon } from "../../components/RoomIcon";
import { tokens } from "../../styles/tokens";

/** The compact Lato Room chip extracted from Project entries' Shared in row. */
export function RoomIdentityChip({ name, avatarUrl, automated = false, onPress, href, accessibilityLabel }: {
  href?: string;
  name: string;
  avatarUrl?: string | null;
  automated?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  return <IdentityChip name={name} icon={<RoomIcon name={name} avatarUrl={avatarUrl} size={16} />}
    trailing={automated && <Icon name="lightningFill" size={12} color={tokens.gray50} />}
    onPress={onPress} href={href} accessibilityLabel={accessibilityLabel} />;
}

export function UserIdentityChip({ name, avatarUrl, onRemove }: {
  name: string;
  avatarUrl?: string | null;
  onRemove?: () => void;
}) {
  return <IdentityChip name={name} icon={<UserAvatar username={name} avatarUrl={avatarUrl} size={16} />}
    trailing={onRemove && <Icon name="x" size={12} />} onPress={onRemove}
    accessibilityLabel={onRemove ? `Remove ${name}` : undefined} />;
}

function IdentityChip({ name, icon, trailing, onPress, href, accessibilityLabel }: {
  name: string;
  icon: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  href?: string;
  accessibilityLabel?: string;
}) {
  const content = <View style={styles.content}>
    {icon}
    <Text numberOfLines={1} style={styles.label}>{name}</Text>
    {trailing}
  </View>;
  const button = <Button size="sm" shape="pill" emphasis="outline" color={tokens.border} style={styles.target}
    accessibilityRole={href ? "link" : undefined} accessibilityLabel={accessibilityLabel} onPress={() => onPress?.()}>{content}</Button>;
  if (href) return <Link href={href as "/app"} asChild>{button}</Link>;
  return onPress ? button : <View style={styles.readOnly} accessibilityLabel={accessibilityLabel}>{content}</View>;
}
const styles = StyleSheet.create({
  target: { alignSelf: "flex-start", paddingVertical: 0, maxWidth: "100%", alignItems: "stretch" },
  // Match the shared Button's small outlined pill surface without a false action.
  readOnly: { alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 999, borderWidth: 1, borderColor: tokens.border },
  content: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0, maxWidth: "100%" },
  label: { fontFamily: "Lato", fontSize: 12, lineHeight: 16, color: tokens.ink, flexShrink: 1 },
});
