import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { PageScrollView } from "../../components/PageScrollView";
import { PopupMenu } from "../../components/PopupMenu";
import { ViewportShell } from "../../components/ViewportShell";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { usePasskeys, type PasskeySummary } from "../../hooks/usePasskeys";
import { layout } from "../../styles/layout";
import { PasskeySetup } from "./PasskeySetup";
export function PasskeysScreen() {
  const navigation = useRoomNavigation();
  const { query, update, supported } = usePasskeys();
  const [removing, setRemoving] = useState<PasskeySummary>();
  const [error, setError] = useState<string>();
  return (
    <ViewportShell>
      <PageScrollView contentContainerStyle={layout.section}>
        <View style={layout.row}>
          <Button
            emphasis="bare"
            size="icon"
            accessibilityLabel="Back to profiles"
            onPress={() => navigation.destination("/app/profile")}
          >
            <Icon name="caretLeft" size={24} />
          </Button>
          <Text accessibilityRole="header" style={layout.appBarTitle}>
            Passkeys
          </Text>
        </View>
        {query.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading passkeys" />
        )}
        {query.error && (
          <>
            <Text accessibilityRole="alert" style={layout.text}>
              Could not load your passkeys.
            </Text>
            <Button onPress={() => void query.mutate().catch(() => {})}>
              Try again
            </Button>
          </>
        )}
        {query.data && (
          <>
            {supported ? (
              <PasskeySetup
                busy={update.isMutating}
                onAdd={(name) => update.trigger({ kind: "add", name })}
              />
            ) : (
              <Text style={layout.text}>
                Open A Fire in a supported browser to add a passkey. You can
                still sign in with email.
              </Text>
            )}
            <Text accessibilityRole="header" style={layout.appBarTitle}>
              Your passkeys
            </Text>
            {!query.data.passkeys.length && (
              <Text style={layout.muted}>No passkeys added yet.</Text>
            )}
            {query.data.passkeys.map((key) => (
              <View key={key.id} style={styles.passkey}>
                <Text style={layout.text}>{key.name}</Text>
                <Text style={layout.muted}>
                  Added {new Date(key.created_at).toLocaleDateString()}
                  {key.last_used_at
                    ? ` · Last used ${new Date(key.last_used_at).toLocaleDateString()}`
                    : " · Not used yet"}
                </Text>
                <Button
                  style={styles.remove}
                  emphasis="link"
                  disabled={update.isMutating}
                  accessibilityLabel={`Remove ${key.name}`}
                  onPress={() => {
                    setError(undefined);
                    setRemoving(key);
                  }}
                >
                  Remove
                </Button>
              </View>
            ))}
          </>
        )}
        <PopupMenu
          mode="dialog"
          open={Boolean(removing)}
          title="Remove passkey?"
          dismissDisabled={update.isMutating}
          onClose={() => setRemoving(undefined)}
          actions={[
            {
              id: "cancel",
              label: "Keep passkey",
              disabled: update.isMutating,
              onSelect: () => setRemoving(undefined),
            },
            {
              id: "remove",
              label: update.isMutating ? "Removing…" : "Remove passkey",
              disabled: update.isMutating,
              onSelect: () => {
                if (removing)
                  void update
                    .trigger({ kind: "remove", id: removing.id })
                    .then(() => setRemoving(undefined))
                    .catch((reason) =>
                      setError(
                        reason instanceof Error
                          ? reason.message
                          : "Could not remove this passkey.",
                      ),
                    );
              },
            },
          ]}
        >
          <Text style={layout.text}>
            You will no longer be able to sign in with {removing?.name}. Email
            sign-in will remain available.
          </Text>
          {error && (
            <Text accessibilityRole="alert" style={layout.text}>
              {error}
            </Text>
          )}
        </PopupMenu>
      </PageScrollView>
    </ViewportShell>
  );
}

const styles = StyleSheet.create({
  passkey: { gap: 8, marginBottom: 8 },
  remove: { alignSelf: "flex-start" },
});
