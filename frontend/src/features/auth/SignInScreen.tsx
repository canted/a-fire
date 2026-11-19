import { usePasskeySignIn } from "../../hooks/usePasskeys";
import { usePageSurface } from "../../hooks/usePageSurface";
import { safeRoomReturn } from "../../lib/roomLinks";
import { useEffect, useState } from "react";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import { useAuthentication, useSession } from "../../hooks/useSession";
import { Fire } from "../../components/Fire";
import { tokens } from "../../styles/tokens";
import { StatusBar } from "expo-status-bar";
import { layout } from "../../styles/layout";

export function SignInScreen({
  initialVerify = false,
}: { initialVerify?: boolean } = {}) {
  usePageSurface(tokens.coolDarker, tokens.bright);
  const { ready, signedIn, restricted, error: storageError } = useSession();
  const { next, invitation, email: searchEmail } = useLocalSearchParams<{
    next?: string;
    invitation?: string;
    email?: string;
  }>();
  const router = useRouter();
  const { request, verify, logout } = useAuthentication();
  const [email, setEmail] = useState(initialVerify ? (searchEmail ?? "") : "");
  const [token, setToken] = useState("");
  const [sent] = useState(
    initialVerify &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((searchEmail ?? "").trim()),
  );
  const [error, setError] = useState<string | null>(null);
  const passkey = usePasskeySignIn();
  const busy = request.isMutating || verify.isMutating || passkey.isMutating || logout.isMutating || (initialVerify && sent && restricted);
  useEffect(() => {
    // The public website can request the code before entering Expo. Its legacy
    // storage cannot clear an Expo demo session, so finish that handoff here.
    if (initialVerify && sent && ready && restricted) {
      void logout.trigger().catch(() => setError("Could not end the demo session. Try signing in again."));
    }
  }, [initialVerify, sent, ready, restricted, logout.trigger]);
  if (ready && signedIn && !restricted && !initialVerify)
    return <Redirect href={safeRoomReturn(next) as "/app"} />;
  const submit = async () => {
    if (
      busy ||
      !ready ||
      storageError ||
      (sent
        ? token.length !== 6
        : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    )
      return;
    setError(null);
    try {
      if (sent) {
        await verify.trigger({ email: email.trim(), token });
        router.replace(safeRoomReturn(next) as "/app");
      }
      else {
        await request.trigger({ email: email.trim(), ...(invitation ? { invitation } : {}) });
        router.replace({
          pathname: "/auth/verify",
          params: { email: email.trim(), next: safeRoomReturn(next), ...(invitation ? { invitation } : {}) },
        });
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not sign in. Please try again.",
      );
    }
  };
  const passkeyAction = (
    <Button
      emphasis="link"
      color={tokens.paper}
      size="md"
      shape="pill"
      disabled={!ready || busy || Boolean(storageError)}
      onPress={() => {
        setError(null);
        void passkey
          .trigger()
          .then(() => router.replace(safeRoomReturn(next) as "/app"))
          .catch((reason) =>
            setError(
              reason instanceof Error
                ? reason.message
                : "Could not sign in. Please try again.",
            ),
          );
      }}
    >
      <Text style={styles.startOver}>
        {passkey.isMutating ? "Signing in…" : "Use a passkey"}
      </Text>
    </Button>
  );
  return (
    <SafeAreaView style={[layout.page, styles.page]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={layout.grow}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
        >
          <View style={styles.fire}>
            <Fire />
          </View>
          {sent && (
            <Text style={styles.notice}>
              A code was sent if the email was found
            </Text>
          )}
          <View style={styles.form}>
            <Text accessibilityRole="header" style={[styles.title, !sent && styles.brand]}>
              {sent ? "Enter code" : "a fire"}
            </Text>
            <View style={styles.fields}>
              {(error || storageError) && (
                <Text accessibilityRole="alert" style={styles.notice}>
                  {error || storageError}
                </Text>
              )}

              {sent ? (
                <Input
                  key="code"
                  style={styles.code}
                  placeholderTextColor={tokens.paper}
                  accessibilityLabel="Verification code"
                  value={token}
                  onChangeText={(value) =>
                    setToken(value.replace(/\D/g, "").slice(0, 6))
                  }
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  maxLength={6}
                  onSubmitEditing={() => void submit()}
                />
              ) : (
                <Input
                  style={styles.input}
                  placeholderTextColor={`${tokens.paper}99`}
                  accessibilityLabel="Email address"
                  placeholder="you@example.com"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  onSubmitEditing={() => void submit()}
                />
              )}
              <Button
                style={[styles.button, styles.primaryButton, styles.action]}
                size="md"
                shape="pill"
                disabled={
                  !ready ||
                  busy ||
                  Boolean(storageError) ||
                  (sent
                    ? token.length !== 6
                    : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
                }
                onPress={() => void submit()}
              >
                <Text style={[styles.buttonLabel, styles.primaryButtonLabel]}>
                  {busy ? "Please wait…" : "Sign in"}
                </Text>
              </Button>
              {!sent && passkeyAction}
              {sent && (
                <Button
                  emphasis="link"
                  disabled={busy}
                  onPress={() => {
                    router.replace({
                      pathname: "/auth",
                      params: { next: safeRoomReturn(next), ...(invitation ? { invitation } : {}) },
                    });
                  }}
                >
                  <Text style={styles.startOver}>Start over</Text>
                </Button>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: tokens.coolDarker },
  content: {
    width: "100%",
    maxWidth: 512,
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingBottom: 24,
    alignItems: "center",
    gap: 24,
  },
  fire: { width: 300, maxWidth: "100%", aspectRatio: 836 / 1520 },
  form: { width: 236, gap: 16 },
  fields: { gap: 16 },
  title: {
    color: tokens.bright,
    fontFamily: "Grenze",
    fontWeight: "300",
    fontSize: 36,
    lineHeight: 45,
    textAlign: "center",
  },
  brand: { fontSize: tokens.brandSize, lineHeight: tokens.brandLineHeight },
  startOver: {
    fontFamily: "Lato",
    color: tokens.paper,
    opacity: 0.65,
    fontSize: 16,
    textDecorationLine: "underline",
  },
  notice: {
    color: tokens.bright,
    fontFamily: "Lato",
    fontSize: 14,
    textAlign: "center",
  },
  input: {
    backgroundColor: tokens.charcoal,
    borderColor: tokens.charcoal,
    color: tokens.paper,
    borderRadius: 0,
    fontSize: 14,
    textAlign: "center",
  },
  code: {
    backgroundColor: tokens.charcoal,
    borderColor: tokens.charcoal,
    color: tokens.paper,
    letterSpacing: 14,
    fontSize: 24,
    textAlign: "center",
  },
  button: { backgroundColor: tokens.charcoal },
  primaryButton: { backgroundColor: tokens.bright },
  primaryButtonLabel: { color: tokens.artworkInk },
  buttonLabel: {
    color: tokens.paper,
    fontFamily: "Lato",
    fontSize: tokens.bodySize,
    lineHeight: 20,
  },
  action: { alignSelf: "center" },
});

export function VerifySignInScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <SignInScreen key={email ?? ""} initialVerify />;
}
