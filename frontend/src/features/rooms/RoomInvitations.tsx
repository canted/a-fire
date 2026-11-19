import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { useIncomingInvites } from "../../hooks/useIncomingInvites";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

/** Persistent recipient inbox above All Rooms; shared pending data also drives Home. */
export function RoomInvitations({
  initiallyExpanded = false,
  onAccept,
}: {
  initiallyExpanded?: boolean;
  onAccept: (id: number) => void;
}) {
  const incoming = useIncomingInvites();
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const invitations = incoming.query.data?.invitations ?? [];
  if (incoming.query.isLoading)
    return <ActivityIndicator accessibilityLabel="Loading Room invitations" />;
  if (incoming.query.error)
    return (
      <View style={layout.section}>
        <Text accessibilityRole="alert" style={layout.text}>
          Could not load Room invitations.
        </Text>
        <Button onPress={() => void incoming.query.mutate().catch(() => {})}>
          Retry invitations
        </Button>
      </View>
    );
  if (!invitations.length)
    return initiallyExpanded ? (
      <Text style={layout.muted}>No pending Room invitations.</Text>
    ) : null;
  return (
    <View style={styles.list}>
      <Button
        emphasis="ghost"
        style={layout.row}
        expanded={expanded}
        accessibilityLabel={`${invitations.length} pending Room ${invitations.length === 1 ? "invitation" : "invitations"}`}
        onPress={() => setExpanded(!expanded)}
      >
        <Icon name="bell" />
        <Text style={[layout.text, layout.grow]}>
          {invitations.length} pending Room{" "}
          {invitations.length === 1 ? "invitation" : "invitations"}
        </Text>
        <View style={expanded ? styles.expanded : undefined}>
          <Icon name="caretRight" size={16} />
        </View>
      </Button>
      {incoming.error && (
        <Text accessibilityRole="alert" style={layout.text}>
          {incoming.error}
        </Text>
      )}
      {expanded &&
        invitations.map((invitation) => (
          <View
            key={`${invitation.kind}-${invitation.id}`}
            style={styles.invitation}
          >
            <Text accessibilityRole="header" style={layout.text}>
              {invitation.roomName}
            </Text>
            <Text style={layout.muted}>
              {invitation.inviterName} invited you to this Room.
            </Text>
            <View style={[layout.row, styles.actions]}>
              <Button
                accessibilityLabel={`Accept invitation to ${invitation.roomName}`}
                disabled={incoming.busy}
                onPress={() =>
                  void incoming.respond(invitation, "accept").then((result) => {
                    if (result) onAccept(result.roomId);
                  })
                }
              >
                Accept
              </Button>
              <Button
                accessibilityLabel={`Decline invitation to ${invitation.roomName}`}
                emphasis="ghost"
                disabled={incoming.busy}
                onPress={() => void incoming.respond(invitation, "decline")}
              >
                Decline
              </Button>
            </View>
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, paddingTop: 12 },
  invitation: {
    gap: 8,
    padding: 16,
    backgroundColor: tokens.raisedSurface,
    borderRadius: 16,
  },
  actions: { justifyContent: "flex-start", gap: 12, paddingTop: 4 },
  expanded: { transform: [{ rotate: "90deg" }] },
});
