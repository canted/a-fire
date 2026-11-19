import { Redirect, useLocalSearchParams } from "expo-router";
import { useSession } from "../../hooks/useSession";
import { StyleSheet, Text, View } from "react-native";
import { Fire } from "../../components/Fire";
import { Button } from "../../components/Button";
import { PageScrollView } from "../../components/PageScrollView";
import { useDemoAccess } from "../../hooks/useDemoAccess";
import { usePageSurface } from "../../hooks/usePageSurface";
import { tokens } from "../../styles/tokens";

export function DemoArrivalView({ available, ready, busy, error, onOpen }: {
  available: boolean; ready: boolean; busy: boolean; error?: string; onOpen: () => void;
}) {
  usePageSurface(tokens.coolDarker, tokens.bright);
  return <PageScrollView style={styles.page} contentContainerStyle={styles.content}>
    <View style={styles.brand}>
      <View style={styles.fire}><Fire /></View>
      <Text accessibilityRole="header" style={styles.brandName}>a fire</Text>
    </View>
    <View style={styles.form}>
      <View style={styles.introduction}>
        <Text accessibilityRole="header" aria-level={2} style={styles.title}>See how this all works</Text>
        <Text style={[styles.copy, styles.description]}>Get a feel for the app with a ready-to-explore demo.</Text>
      </View>
      {ready && !available && <Text style={styles.copy}>Open the full demo link you were given to get started.</Text>}
      {error && <Text accessibilityRole="alert" style={styles.copy}>{error}</Text>}
      <Button disabled={!ready || !available || busy} onPress={onOpen} style={styles.button}>
        <Text style={styles.label}>{busy ? "Opening…" : "Try the demo"}</Text>
      </Button>
    </View>
  </PageScrollView>;
}
export function DemoArrival() {
  const demo = useDemoAccess();
  const session = useSession();
  const { demoNext, demoUser } = useLocalSearchParams<{ demoNext?: string; demoUser?: string }>();
  if (session.ready && session.signedIn && session.subject === demoUser && demoNext && /^\/app\/rooms\/\d+$/.test(demoNext))
    return <Redirect href={demoNext as `/app/rooms/${string}`} />;
  return <DemoArrivalView {...demo} error={demo.storageError ?? demo.error?.message} onOpen={() => { void demo.open().catch(() => {}); }} />;
}
const styles = StyleSheet.create({
  page: { backgroundColor: tokens.coolDarker },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 48, gap: 64 },
  brand: { alignItems: "center", width: "100%", gap: 24 },
  fire: { width: 180, maxWidth: "100%", aspectRatio: 836 / 1520 },
  brandName: { color: tokens.bright, fontFamily: "Grenze", fontWeight: "300", fontSize: tokens.brandSize, lineHeight: tokens.brandLineHeight, textAlign: "center" },
  form: { maxWidth: 360, width: "100%", gap: 24 },
  introduction: { gap: 16, alignItems: "center" },
  description: { maxWidth: 280 },
  title: { color: tokens.brightSoft, fontFamily: "Lato", fontSize: 25.6, lineHeight: 34, textAlign: "center" },
  copy: { color: tokens.brightSoft, fontFamily: "Lato", fontSize: 16, lineHeight: 24, textAlign: "center" },
  button: { backgroundColor: tokens.bright, alignSelf: "center" },
  label: { color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16 },
});
