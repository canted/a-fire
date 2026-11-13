import { StyleSheet, Text, View } from "react-native";
import { ObjectIdentity } from "../../components/ObjectIdentity";
import { UserAvatar } from "../../components/UserAvatar";
import { tokens } from "../../styles/tokens";

export function HomeReplyAuthor({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  return <ObjectIdentity size="compact" icon={size => <UserAvatar username={name} avatarUrl={avatarUrl} size={size} />} weight="bold" numberOfLines={1} style={styles.author}>{name}</ObjectIdentity>;
}

/** Saved Project replies and incoming Room replies share the same author-first tile body. */
export function HomeReplyContent({ author, avatarUrl, text, featured = false }: { author: string; avatarUrl?: string | null; text: string; featured?: boolean }) {
  return <View pointerEvents="none" style={[styles.body, featured && styles.featured]}>
    <HomeReplyAuthor name={author} avatarUrl={avatarUrl} />
    <Text style={styles.text}>{text}</Text>
  </View>;
}
const styles = StyleSheet.create({
  body: { flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden", padding: 4, gap: 4 },
  featured: { padding: 8, gap: 8 },
  author: { minWidth: 0, flexShrink: 0 },
  text: { fontFamily: "Lato", fontSize: 14, lineHeight: 19.6, color: tokens.ink },
});
