import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { PageScrollView } from "../../components/PageScrollView";
import { useDemoAccess } from "../../hooks/useDemoAccess";
import { usePageSurface } from "../../hooks/usePageSurface";
import { tokens } from "../../styles/tokens";

export function DemoArrivalView({ available, ready, signedIn, busy, error, onOpen }: {
  available: boolean; ready: boolean; signedIn: boolean; busy: boolean; error?: string; onOpen: () => void;
}) {
  usePageSurface(tokens.coolDarker, tokens.bright);
  return <PageScrollView style={styles.page} contentContainerStyle={styles.content}>
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.title}>Subway listening party</Text>
      <Text style={styles.copy}>Listen, leave feedback, or share something as Alex. The people and conversation are fictional; the music is real.</Text>
      {signedIn && <Text style={styles.copy}>Opening the demo will switch your signed-in account to Alex.</Text>}
      {ready && !available && <Text style={styles.copy}>Open the full demo link you were given to get started.</Text>}
      {error && <Text accessibilityRole="alert" style={styles.copy}>{error}</Text>}
      <Button disabled={!ready || !available || busy} onPress={onOpen} style={styles.button}>
        <Text style={styles.label}>{busy ? "Opening…" : "Open demo"}</Text>
      </Button>
    </View>
  </PageScrollView>;
}
export function DemoArrival() {
  const demo = useDemoAccess();
  const router = useRouter();
  return <DemoArrivalView {...demo} error={demo.storageError ?? demo.error?.message} onOpen={() => { void demo.open().then(path => { if (path) router.replace(path as `/app/rooms/${string}`); }).catch(() => {}); }} />;
}
const styles = StyleSheet.create({
  page: { backgroundColor: tokens.coolDarker },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 48 },
  form: { maxWidth: 360, width: "100%", gap: 24 },
  title: { color: tokens.bright, fontFamily: "Grenze", fontSize: 36, lineHeight: 45, textAlign: "center" },
  copy: { color: tokens.paper, fontFamily: "Lato", fontSize: 16, lineHeight: 24, textAlign: "center" },
  button: { backgroundColor: tokens.bright, alignSelf: "center" },
  label: { color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16 },
});
