import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import { layout } from "../../styles/layout";

export function PasskeySetup({
  busy,
  onAdd,
  onAdded,
}: {
  busy: boolean;
  onAdd: (name: string) => Promise<unknown>;
  onAdded?: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const add = async () => {
    if (busy || !name.trim()) return;
    setError(undefined);
    setSaved(false);
    try {
      await onAdd(name.trim());
      setName("");
      setSaved(true);
      onAdded?.();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not add your passkey. Try again.",
      );
    }
  };
  return (
    <View style={styles.form}>
      <Text style={layout.text}>
        Sign in with your device’s fingerprint, face recognition, or screen
        lock. You can add more than one passkey and still sign in with email.
      </Text>
      <View style={styles.field}>
        <Text style={layout.text}>Passkey name</Text>
        <Input
          accessibilityLabel="Passkey name"
          placeholder="For example, Personal phone"
          value={name}
          maxLength={100}
          editable={!busy}
          onChangeText={(value) => {
            setName(value);
            setSaved(false);
          }}
          onSubmitEditing={() => void add()}
        />
      </View>
      <Button
        style={styles.action}
        disabled={busy || !name.trim()}
        onPress={() => void add()}
      >
        {busy ? "Adding passkey…" : "Add a passkey"}
      </Button>
      {error && (
        <Text accessibilityRole="alert" style={layout.text}>
          {error}
        </Text>
      )}
      {saved && (
        <Text accessibilityLiveRegion="polite" style={layout.text}>
          Passkey added.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  field: { gap: 8 },
  action: { alignSelf: "flex-start" },
});
