import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { ViewportShell } from "../../components/ViewportShell";
import { useInvitationOnboarding } from "../../hooks/useInvitationOnboarding";
import { InvitationArrival } from "./InvitationArrival.web";
import { InvitationAuthentication } from "./InvitationAuthentication";
import { tokens } from "../../styles/tokens";
import styles from "./InvitationArrival.module.css";

export function AcceptInviteScreen() {
  const { token = "" } = useLocalSearchParams<{ token: string }>();
  const flow = useInvitationOnboarding(token);
  const data = flow.preview.data;
  return <InvitationArrival roomName={data?.room?.name || "a Room"} inviter={data?.invited_by.username || "Someone"}
    initialStage={flow.resume ? "access" : "invitation"} roomReady={false} showWelcome={false}
    accessComplete={Boolean(flow.destination)} onCovered={flow.navigate} onAccept={flow.begin}
    disabled={!flow.session.ready || Boolean(flow.session.error) || flow.preview.isLoading || Boolean(flow.preview.error) || !data || data.status === "expired"}
    invitationContent={<>
      {flow.preview.isLoading && <Text style={local.notice}>Loading invitation…</Text>}
      {flow.preview.error && <><Text accessibilityRole="alert" style={local.notice}>Could not load this invitation.</Text><Button emphasis="link" color={tokens.bright} onPress={() => void flow.preview.mutate()}>Try again</Button></>}
      {data?.status === "expired" && <Text accessibilityRole="alert" style={local.notice}>This invitation has expired. Ask for a new link.</Text>}
      {data?.status === "used" && <Text style={local.notice}>This invitation was already claimed. Sign in with the email that received it to reopen the Room.</Text>}
      {flow.session.error && <Text accessibilityRole="alert" style={local.notice}>{flow.session.error}</Text>}
    </>}
    accessContent={<ViewportShell surface="#f5b41a" className={styles.accessViewport} suppressAudioPlayer suppressToolbar>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={local.accessScroll}>
        <View style={local.accessForm}>
          <Text style={local.roomName}>{data?.room?.name || "A Fire"}</Text>
          {flow.error && <Text accessibilityRole="alert" style={local.error}>{flow.error}</Text>}
          <InvitationAuthentication invitation={token} onAuthenticated={flow.accept} />
          {flow.session.signedIn && <Button emphasis="link" color={tokens.artworkInk} onPress={() => void flow.signOut()}>Sign in with a different account</Button>}
        </View>
      </ScrollView>
    </ViewportShell>}
  >{null}</InvitationArrival>;
}
const local = StyleSheet.create({
  notice: { color: tokens.bright, fontFamily: "Lato", fontSize: 16, textAlign: "center", lineHeight: 24 },
  accessScroll: { flexGrow: 1, justifyContent: "center", paddingVertical: 32, paddingHorizontal: 32 },
  accessForm: { width: "100%", maxWidth: 360, alignSelf: "center", gap: 24 },
  roomName: { color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16, textAlign: "center" },
  error: { color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16, lineHeight: 24, textAlign: "center" },
});
