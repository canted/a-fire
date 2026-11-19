import { useInvitePreview } from "../../hooks/useInvitePreview";
import { usePageSurface } from "../../hooks/usePageSurface";
import { useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Button } from "../../components/Button";
import { Fire } from "../../components/Fire";
import { useAuthentication, useSession } from "../../hooks/useSession";
import { inviteRecoveryMessage } from "../../lib/api/authInvite";
import { safeRoomReturn } from "../../lib/roomLinks";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";

export function AcceptInviteScreen() {
  usePageSurface(tokens.coolDarker, tokens.bright);
  const { token } = useLocalSearchParams<{ token: string }>();
  const { ready, signedIn, error: storageError } = useSession();
  const { invite } = useAuthentication();
  const preview = useInvitePreview(token);
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [recovery, setRecovery] = useState(false);
  const flight = useRef(false);
  const accept = async () => {
    if (flight.current || !ready || storageError) return;
    if (!token) {
      setError("Invalid invite link.");
      return;
    }
    if (preview.data?.single_use_link && !signedIn) {
      router.push({ pathname: "/auth", params: { next: `/auth/invite/${token}`, invitation: token } });
      return;
    }
    flight.current = true;
    setError(undefined);
    setRecovery(false);
    try {
      const result = await invite.trigger(token);
      router.replace(safeRoomReturn(result.redirect));
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : "Unable to accept this invite right now.";
      const recover = inviteRecoveryMessage(message);
      setError(recover || message);
      setRecovery(Boolean(recover));
    } finally {
      flight.current = false;
    }
  };
  return (
    <SafeAreaView style={[layout.page, styles.page]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.fire}>
          <Fire />
        </View>
        <Text style={styles.tagline}>gather round</Text>
        <Text accessibilityRole="header" style={styles.brand}>
          a fire
        </Text>
        {preview.data && <Text style={styles.notice}>
          {preview.data.invited_by.username} invited you to {preview.data.room?.name || "a Room"}.
          {preview.data.single_use_link ? " This link admits one person. Verify your email and join to claim it." : ""}
        </Text>}
        {preview.error && <Text accessibilityRole="alert" style={styles.notice}>Could not load this invitation. Check the link or try again.</Text>}
        {preview.error && <Button emphasis="link" color={tokens.bright} onPress={() => void preview.mutate()}>Try again</Button>}
        {preview.data?.status === "expired" && <Text accessibilityRole="alert" style={styles.notice}>This invitation has expired. Ask for a new link.</Text>}
        {preview.data?.status === "used" && <Text style={styles.notice}>This invitation has already been claimed. If you claimed it, sign in to reopen the Room.</Text>}
        <Button
          shape="pill"
          size="md"
          color={tokens.bright}
          disabled={!ready || preview.isLoading || Boolean(preview.error) || preview.data?.status === "expired" || invite.isMutating || Boolean(storageError)}
          onPress={() => {
            void accept();
          }}
        >
          <Text style={styles.actionLabel}>
            {invite.isMutating ? "Accepting…" : "Accept invitation"}
          </Text>
        </Button>
        {(error || storageError) && (
          <Text accessibilityRole="alert" style={styles.notice}>
            {error || storageError}
          </Text>
        )}
        {recovery && (
          <Button
            emphasis="link"
            color={tokens.bright}
            onPress={() => router.push({ pathname: "/auth", params: { next: `/auth/invite/${token}` } })}
          >
            Sign in
          </Button>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { backgroundColor: tokens.coolDarker },
  content: {
    alignItems: "center",
    padding: 24,
    gap: 16,
    width: "100%",
    maxWidth: 512,
    alignSelf: "center",
  },
  fire: { width: 300, maxWidth: "100%", aspectRatio: 836 / 1520 },
  tagline: { color: tokens.bright, fontFamily: "Lato", fontSize: 14 },
  brand: { color: tokens.bright, fontFamily: "Grenze", fontWeight: "300", fontSize: tokens.brandSize, lineHeight: tokens.brandLineHeight },
  actionLabel: {
    color: tokens.artworkInk,
    fontFamily: "Lato",
    fontSize: tokens.bodySize,
    lineHeight: 20,
  },
  notice: {
    color: tokens.bright,
    fontFamily: "Lato",
    fontSize: 14,
    textAlign: "center",
  },
});
