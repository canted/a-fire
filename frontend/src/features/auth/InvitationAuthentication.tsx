import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import { useInvitationAuthentication } from "../../hooks/useInvitationAuthentication";
import { tokens } from "../../styles/tokens";

/** The invitation access form uses the same authenticated session owner as ordinary sign-in. */
export function InvitationAuthentication(props: {
  invitation: string;
  onAuthenticated: () => Promise<void>;
}) {
  const form = useInvitationAuthentication(props);
  return <View style={styles.form}>
    <Text accessibilityRole="header" style={styles.title}>
      {form.authenticated ? "You’re signed in." : form.sent ? "Check your email." : "You’re almost here."}
    </Text>
    <Text style={styles.text}>
      {form.authenticated
        ? "Continue to claim your invitation and enter the Room."
        : form.sent
          ? `If ${form.email} can join, a code has been sent. Enter the six-digit code to continue.`
          : "Verify your email to join the Room."}
    </Text>
    {!form.authenticated && <>
      <Text style={styles.label}>{form.sent ? "Verification code" : "Email address"}</Text>
      {form.sent ? <Input key="code" autoFocus accessibilityLabel="Verification code"
        value={form.code} onChangeText={form.setCode} keyboardType="number-pad"
        autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={6}
        editable={!form.busy} style={styles.input} placeholderTextColor={tokens.artworkInk}
        onSubmitEditing={() => { void form.submit(); }} />
        : <Input key="email" autoFocus accessibilityLabel="Email address" value={form.email}
          onChangeText={form.setEmail} keyboardType="email-address" autoComplete="email"
          autoCapitalize="none" autoCorrect={false} editable={!form.busy}
          style={styles.input} placeholderTextColor={tokens.artworkInk}
          onSubmitEditing={() => { void form.submit(); }} />}
    </>}
    {form.error && <Text accessibilityRole="alert" style={styles.text}>{form.error}</Text>}
    <Button style={styles.action} shape="pill" color={tokens.artworkInk} disabled={!form.canSubmit}
      onPress={() => { void form.submit(); }}>
      <Text style={styles.primaryLabel}>{form.busy ? "Please wait…" : form.authenticated ? "Continue to the Room" : "Sign in"}</Text>
    </Button>
    {form.sent && !form.authenticated ? <View style={styles.actions}>
      <Button emphasis="link" color={tokens.artworkInk} disabled={form.busy} onPress={form.startOver}>Start over</Button>
      <Button emphasis="link" color={tokens.artworkInk} disabled={!form.canResend} onPress={() => { void form.resend(); }}>
        {form.resendSeconds ? `Resend in ${form.resendSeconds}s` : "Resend code"}
      </Button>
    </View> : !form.authenticated && <Button emphasis="link" color={tokens.artworkInk}
      disabled={!form.canUsePasskey} onPress={() => { void form.usePasskey(); }}>Use a passkey</Button>}
  </View>;
}

const styles = StyleSheet.create({
  form: { gap: 20, width: "100%" },
  title: { fontFamily: "Grenze", fontWeight: "300", fontSize: 40, lineHeight: 44, color: tokens.artworkInk, textAlign: "center" },
  text: { fontFamily: "Lato", fontSize: 16, lineHeight: 24, color: tokens.artworkInk, textAlign: "center" },
  label: { fontFamily: "Lato", fontSize: 16, color: tokens.artworkInk, marginBottom: -12, textAlign: "center" },
  input: { color: tokens.artworkInk, backgroundColor: tokens.bright, borderColor: "#9d6519", textAlign: "center" },
  primaryLabel: { color: tokens.bright, fontFamily: "Lato", fontSize: 16 },
  action: { alignSelf: "center" },
  actions: { flexDirection: "row", justifyContent: "center", gap: 16, flexWrap: "wrap" },
});
