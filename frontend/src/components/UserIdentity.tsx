import { StyleSheet, type StyleProp, type TextStyle } from "react-native";
import { UserAvatar } from "./UserAvatar";
import {
  ObjectIdentity,
  ObjectName,
  type IdentitySize,
} from "./ObjectIdentity";

/** Shared Wall identity; compact names also accompany feedback stripes. */
export function UserIdentityName({
  username,
  compact = false,
  inline = false,
  style,
  size,
}: {
  username: string;
  compact?: boolean;
  inline?: boolean;
  style?: StyleProp<TextStyle>;
  size?: IdentitySize;
}) {
  return (
    <ObjectName
      weight="bold"
      size={size ?? (compact ? "small" : "standard")}
      numberOfLines={inline ? undefined : 1}
      style={[!inline && styles.truncated, style]}
    >
      {username}
    </ObjectName>
  );
}
export function UserIdentity({
  username,
  avatarUrl,
  size = "standard",
}: {
  username: string;
  avatarUrl?: string | null;
  size?: IdentitySize;
}) {
  return (
    <ObjectIdentity
      icon={(iconSize) => (
        <UserAvatar username={username} avatarUrl={avatarUrl} size={iconSize} />
      )}
      size={size}
      weight="bold"
      numberOfLines={1}
    >
      {username}
    </ObjectIdentity>
  );
}
const styles = StyleSheet.create({
  truncated: { flex: 1, minWidth: 0 },
});
