import { ObjectIdentity } from "../../components/ObjectIdentity";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { UserAvatar } from "../../components/UserAvatar";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";
export function MemberProfileHeader({
  username,
  profileLine,
  avatarUrl,
  isCurrentUser,
  onEdit,
}: {
  username: string;
  profileLine?: string | null;
  avatarUrl?: string | null;
  isCurrentUser?: boolean;
  onEdit: () => void;
}) {
  return (
    <View style={styles.header}>
      <ObjectIdentity size="heading" weight="bold" accessibilityRole="header"
        icon={iconSize => <UserAvatar username={username} avatarUrl={avatarUrl} size={iconSize} />}
        style={layout.grow}
        supporting={profileLine ? <Text style={layout.muted}>{profileLine}</Text> : undefined}>
        {username}
      </ObjectIdentity>
      {isCurrentUser && (
        <Button
          emphasis="bare"
          shape="pill"
          size="sm"
          style={styles.edit}
          onPress={onEdit}
        >
          Edit profile
        </Button>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    minHeight: 44,
    gap: 8,
    alignItems: "center",
  },
  edit: {
    alignSelf: "flex-start",
    backgroundColor: tokens.surface,
    paddingHorizontal: 11,
  },
});
