import { useId, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { tokens } from "../../styles/tokens";
import invitationArtwork from "./assets/circle-invitation.webp";

export type InvitationTreatment =
  | "warm"
  | "postcard"
  | "night"
  | "ember"
  | "peach"
  | "lagoon";

export type InvitationPalette =
  | "ember"
  | "rose"
  | "mint"
  | "lilac"
  | "meadow"
  | "citron"
  | "lime";
export type InvitationIcon =
  | "envelopeOpen"
  | "doorOpen"
  | "ticket"
  | "handWaving";
const palettes = {
  ember: { from: tokens.bright, to: tokens.orange, strength: 0.82 },
  rose: { from: tokens.coolSoft, to: tokens.red, strength: 0.58 },
  mint: { from: tokens.coolPale, to: tokens.green, strength: 0.82 },
  lilac: { from: tokens.coolSoft, to: tokens.purple, strength: 0.58 },
  meadow: {
    from: tokens.invitationMeadowLight,
    to: tokens.invitationMeadowGreen,
    strength: 0.82,
  },
  citron: {
    from: tokens.invitationLeafGreen,
    to: tokens.invitationCitron,
    strength: 0.82,
  },
  lime: {
    from: tokens.invitationSeafoam,
    to: tokens.invitationLime,
    strength: 0.82,
  },
} as const;

/** One actionable invitation summary in the existing Home mosaic. */
export function HomeInvitationTile({
  count,
  featured,
  treatment = "ember",
  palette = "mint",
  invitationIcon = "envelopeOpen",
  onPress,
}: {
  count: number;
  featured: boolean;
  treatment?: InvitationTreatment;
  palette?: InvitationPalette;
  invitationIcon?: InvitationIcon;
  onPress: () => void;
}) {
  const dark = treatment === "postcard" || treatment === "night";
  const gradient =
    treatment === "ember" || treatment === "peach" || treatment === "lagoon";
  const [short, setShort] = useState(false);
  const [roomy, setRoomy] = useState(featured);
  const foreground = dark ? tokens.bright : tokens.artworkInk;
  const title = roomy
    ? `${count} Room\n${count === 1 ? "invitation" : "invitations"}`
    : `${count} ${count === 1 ? "invite" : "invites"}`;
  return (
    <View
      style={styles.frame}
      onLayout={(event) =>
        setRoomy(
          event.nativeEvent.layout.width >= 136 &&
            event.nativeEvent.layout.height >= 136,
        )
      }
    >
      <Button
        emphasis="bare"
        accessibilityLabel={`${count} pending Room ${count === 1 ? "invitation" : "invitations"}. View invitations.`}
        style={[styles.tile, dark && styles.dark, !roomy && styles.compact]}
        onPress={onPress}
      >
        {gradient && (
          <InvitationGradient treatment={treatment} palette={palette} />
        )}
        {treatment === "postcard" && roomy && (
          <Image
            source={
              typeof invitationArtwork === "string"
                ? { uri: invitationArtwork }
                : invitationArtwork
            }
            accessible={false}
            style={styles.artwork}
          />
        )}
        <View
          onLayout={(event) => setShort(event.nativeEvent.layout.height < 136)}
          style={[styles.content]}
        >
          {roomy && !dark && !short && (
            <View style={styles.top}>
              <View style={[styles.seal, dark && styles.darkSeal]}>
                <Icon name={invitationIcon} size={20} color={foreground} />
              </View>
              <Icon name="plus" size={20} color={foreground} />
            </View>
          )}
          <View
            style={[
              styles.message,
              treatment === "night" && roomy && styles.nightMessage,
              treatment === "postcard" && roomy && styles.postcardMessage,
            ]}
          >
            <Text
              style={[
                styles.title,
                !roomy && styles.compactTitle,
                roomy && short && styles.shortTitle,
                { color: foreground },
              ]}
            >
              {title}
            </Text>
            <View style={styles.action}>
              {roomy && (
                <Text style={[styles.actionText, { color: foreground }]}>
                  View invitations
                </Text>
              )}
              <Icon
                name="arrowRight"
                size={roomy ? 20 : 16}
                color={foreground}
              />
            </View>
          </View>
        </View>
      </Button>
    </View>
  );
}

/** Static, vector colour fields keep all gradient treatments on the same tile. */
function InvitationGradient({
  treatment,
  palette,
}: {
  treatment: InvitationTreatment;
  palette: InvitationPalette;
}) {
  const id = useId().replace(/:/g, "");
  const colors = palettes[palette];
  return (
    <Svg
      pointerEvents="none"
      accessible={false}
      aria-hidden={true}
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
    >
      <Defs>
        <LinearGradient id={`${id}-ember`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.from} />
          <Stop offset="0.4" stopColor={colors.from} />
          <Stop
            offset="1"
            stopColor={colors.to}
            stopOpacity={colors.strength}
          />
        </LinearGradient>
        <RadialGradient id={`${id}-peach`} cx="1" cy="0" rx="1.2" ry="1.2">
          <Stop offset="0" stopColor={tokens.unseenIndicator} />
          <Stop offset="1" stopColor={tokens.bright} />
        </RadialGradient>
        <RadialGradient id={`${id}-lagoon`} cx="1" cy="0" rx="1.1" ry="1.1">
          <Stop offset="0" stopColor={tokens.aqua} />
          <Stop offset="1" stopColor={tokens.coolPale} />
        </RadialGradient>
        <RadialGradient id={`${id}-light`} cx="0" cy="1" rx="1" ry="1">
          <Stop offset="0" stopColor={tokens.coolSoft} stopOpacity="0.9" />
          <Stop offset="1" stopColor={tokens.coolSoft} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {treatment === "ember" && (
        <Rect width="100%" height="100%" fill={colors.from} />
      )}
      <Rect width="100%" height="100%" fill={`url(#${id}-${treatment})`} />
      {treatment === "lagoon" && (
        <Rect width="100%" height="100%" fill={`url(#${id}-light)`} />
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  frame: { width: "100%", height: "100%" },
  tile: {
    width: "100%",
    height: "100%",
    minHeight: 0,
    borderRadius: 4,
    backgroundColor: tokens.bright,
    padding: 16,
    alignItems: "stretch",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  dark: { backgroundColor: tokens.coolDarker },
  compact: { padding: 12 },
  content: { flex: 1, justifyContent: "space-between", gap: 12 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  seal: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: tokens.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  darkSeal: { backgroundColor: tokens.charcoal },
  message: { gap: 10, marginTop: "auto" },
  title: {
    fontFamily: "BarlowCondensedSemibold",
    fontSize: 27,
    lineHeight: 28,
  },
  compactTitle: { fontSize: 17, lineHeight: 19 },
  shortTitle: { fontSize: 24, lineHeight: 25 },
  nightMessage: { flex: 1, marginTop: 0, justifyContent: "space-between" },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  actionText: { fontFamily: "Lato", fontSize: 12, lineHeight: 16 },
  artwork: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  postcardMessage: {
    marginHorizontal: -16,
    marginBottom: -16,
    padding: 16,
    backgroundColor: tokens.coolDarker,
  },
});
