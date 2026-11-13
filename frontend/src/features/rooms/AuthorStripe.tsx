import { useMemo, useState } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";
import pattern from "../../lib/patternGenerator";
import { useIdentityImage } from "../../hooks/useIdentityImage";

/** Shared author stripe for Chat, replies and feedback previews. */
export function AuthorStripe({
  size = "standard",
  name,
  avatarUrl,
  continuation,
  continues,
}: {
  name: string;
  size?: "standard" | "compact" | "wall" | "savedReply";
  avatarUrl?: string | null;
  continuation?: boolean;
  continues?: boolean;
}) {
  const width = size === "wall" ? 16 : size === "compact" ? 12 : size === "savedReply" ? 19 : 20;
  const height = 1440 * (width / 20);
  const xml = useMemo(
    () => pattern(name.trim(), { width: 20, height: 1440 }),
    [name],
  );
  const uploaded = useIdentityImage(avatarUrl);
  const [failed, setFailed] = useState<string>();
  const source = uploaded && failed !== uploaded.uri ? uploaded : undefined;
  return (
    <View
      style={[
        styles.stripe,
        { width, borderRadius: width / 2 },
        continuation && styles.continuation,
        continues && styles.continues,
      ]}
      accessibilityLabel={`${name} avatar`}
    >
      {source || Platform.OS === "web" ? (
        <Image
          source={
            source || { uri: `data:image/svg+xml,${encodeURIComponent(xml)}` }
          }
          resizeMode="cover"
          style={
            source
              ? [StyleSheet.absoluteFill, styles.portrait]
              : [styles.stripeImage, { width, height }]
          }
          onError={() => source && setFailed(source.uri)}
        />
      ) : (
        <SvgXml
          style={styles.stripeImage}
          xml={xml}
          width={width}
          height={height}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  stripeImage: { position: "absolute", top: 0, left: 0 },
  portrait: { width: "100%", height: "100%", ...(Platform.OS === "web" ? { objectPosition: "top center" } : {}) },
  stripe: { width: 20, overflow: "hidden", borderRadius: 10 },
  continuation: { borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: 0 },
  continues: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 0, marginBottom: 0 },
});
