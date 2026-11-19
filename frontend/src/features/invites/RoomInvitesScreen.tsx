import { useState } from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "../../components/Button";
import { AutocompleteMatch, AutocompletePanel } from "../content/AutocompleteMatch";
import { UserIdentityChip } from "../rooms/RoomIdentityChip";
import { Input } from "../../components/Input";
import { shareAppLink } from "../../lib/shareLink";
import { useRoomInvites } from "../../hooks/useRoomInvites";
import type {
  InviteSuggestionPayload,
  CreateInvitePayload,
} from "../../lib/api/invites";
import {
  validEmail,
  inviteSuggestionLabel,
  inviteDate,
} from "../../lib/invitePresentation";
import { submitsPlainComposer } from "../../lib/plainMentionDraft";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";

export function RoomInvitesScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return (
    <Redirect
      href={{
        pathname: "/app/rooms/[roomId]/settings",
        params: { roomId, "#": "invites" },
      }}
    />
  );
}
export function RoomInvites({ room }: { room: string }) {
  const [wide, setWide] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [hostEmail, setHostEmail] = useState("");
  const [selected, setSelected] = useState<InviteSuggestionPayload>();
  const query = useRoomInvites(room, selected ? "" : recipient);
  const suggestions = query.suggestions.data?.suggestions.slice(0, 8) ?? [];
  const chooseSuggestion = (person: InviteSuggestionPayload) => {
    setSelected(person);
    setRecipient(person.display_name);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
  };
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<{ action: "room" | "host" | "link" | "revoke"; text: string }>();
  const notice = (action: NonNullable<typeof message>["action"]) => message?.action === action && (
    <Text role="status" accessibilityLiveRegion="polite" style={styles.notice}>{message.text}</Text>
  );
  const [copyFeedback, setCopyFeedback] = useState<{
    path: string;
    message: string;
    failed?: boolean;
  }>();
  const [linkBusy, setLinkBusy] = useState(false);
  const copyLink = async (path: string) => {
    setError(undefined);
    setMessage(undefined);
    setCopyFeedback(undefined);
    try {
      const result = await shareAppLink(path);
      if (result) setCopyFeedback({ path, message: result });
    } catch {
      setCopyFeedback({ path, message: "Could not copy the link. Try again.", failed: true });
    }
  };
  const createLink = async () => {
    if (linkBusy || query.busy) return;
    setLinkBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      await query.createLink();
      setMessage({ action: "link", text: "Invitation link created. Copy it below to share." });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the link.");
    } finally {
      setLinkBusy(false);
    }
  };
  const revokeLink = async (id: number) => {
    if (linkBusy) return;
    setLinkBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      await query.revoke(id);
      setMessage({ action: "revoke", text: "Invitation link revoked." });
    } catch {
      setError("Could not revoke this link. Try again.");
    } finally {
      setLinkBusy(false);
    }
  };
  async function send(payload: CreateInvitePayload) {
    setError(undefined);
    setMessage(undefined);
    try {
      await query.send(payload);
      if (payload.invite_type === "room_invite") {
        setRecipient("");
        setSelected(undefined);
        setSuggestionsOpen(false);
        setMessage({ action: "room", text: "Invitation created. Email delivery is pending." });
      } else {
        setHostEmail("");
        setMessage({ action: "host", text: "Host invite sent." });
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not send the invite. Try again.",
      );
    }
  }
  if (query.room.isLoading)
    return (
      <ActivityIndicator accessibilityLabel="Loading invite permissions" />
    );
  if (query.room.error)
    return (
      <Button
        style={styles.target}
        onPress={() => {
          void query.room.mutate().catch(() => {});
        }}
      >
        Retry invite permissions
      </Button>
    );
  if (!query.allowed)
    return (
      <Text accessibilityRole="alert" style={layout.text}>
        You do not have permission to manage invitations for this Room.
      </Text>
    );
  const validRecipient = Boolean(selected) || validEmail(recipient);
  const sendRoom = () => {
    if (validRecipient && !query.busy)
      void send({
        invite_type: "room_invite",
        room_id: room,
        ...(selected
          ? { invitee_membership_id: selected.invitee_membership_id }
          : { email: recipient.trim() }),
      });
  };
  const sendHost = () => {
    if (!query.busy && validEmail(hostEmail))
      void send({
        invite_type: "new_room_invite",
        room_id: null,
        email: hostEmail.trim(),
      });
  };
  return (
    <View
      style={styles.root}
      onLayout={(event) => setWide(event.nativeEvent.layout.width >= 700)}
    >
      {error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      {query.list.data?.permissions.new_room_invite_allowed && (
        <View style={styles.hostPanel}>
          <View style={styles.hostHeader}>
            <Text accessibilityRole="header" style={styles.hostTitle}>
              Invite to make a NEW room
            </Text>
          </View>
          <View style={styles.hostBody}>
            <Text style={styles.description}>
              They can be the host of a new room
            </Text>
            <View style={[styles.form, wide && styles.formWide]}>
              <View style={styles.grow}>
                <Text style={styles.label}>Email</Text>
                <Input
                  style={layout.raisedInput}
                  accessibilityLabel="New Room host email"
                  placeholder="host@example.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={hostEmail}
                  editable={!query.busy}
                  onChangeText={setHostEmail}
                  onSubmitEditing={sendHost}
                />
              </View>
              <Button
                disabled={query.busy || !validEmail(hostEmail)}
                onPress={sendHost}
              >
                {query.busy ? "Sending…" : "Send host invite"}
              </Button>
            </View>
            {notice("host")}
          </View>
        </View>
      )}
      <View style={styles.form}>
        <View>
          <Text accessibilityRole="header" style={styles.recent}>Invite with a link</Text>
          <Text style={styles.helper}>For one user.</Text>
        </View>
        <Button disabled={query.busy || linkBusy} onPress={() => void createLink()}>
          {query.busy ? "Creating…" : "Create invitation link"}
        </Button>
        {notice("link")}
      </View>
      <View style={styles.form}>
        <View>
          <Text accessibilityRole="header" style={[styles.recent, styles.fieldHeading]}>Invite by email or member</Text>
          <View>
            {!selected && suggestionsOpen && suggestions.length > 0 && (
              <AutocompletePanel label="People you share a Room with" closeLabel="Close invite suggestions"
                onClose={() => { setSuggestionsOpen(false); setActiveSuggestion(-1); }}>
                {suggestions.map((person, index) => (
                  <AutocompleteMatch key={person.invitee_membership_id} person
                    label={person.display_name} rooms={person.shared_communities} avatarUrl={person.avatar_url}
                    accessibilityLabel={inviteSuggestionLabel(person)} active={activeSuggestion === index}
                    onPress={() => chooseSuggestion(person)} />
                ))}
              </AutocompletePanel>
            )}
            {selected ? (
              <View style={styles.selectedField}>
                <UserIdentityChip name={selected.display_name} avatarUrl={selected.avatar_url} onRemove={() => {
                  if (query.busy) return;
                  setRecipient("");
                  setSelected(undefined);
                  setSuggestionsOpen(true);
                }} />
              </View>
            ) : (
              <Input
                autoFocus={suggestionsOpen}
                style={layout.raisedInput}
                accessibilityLabel="Invite email or person"
                placeholder="name or email"
                autoCapitalize="none"
                value={recipient}
                editable={!query.busy}
                onFocus={() => setSuggestionsOpen(true)}
                onSubmitEditing={Platform.OS === "web" ? undefined : sendRoom}
                onKeyPress={(event) => {
                  const key = event.nativeEvent.key;
                  if (key === "Escape") {
                    event.preventDefault();
                    setSuggestionsOpen(false);
                    setActiveSuggestion(-1);
                  } else if (
                    (key === "ArrowDown" || key === "ArrowUp") &&
                    suggestions.length
                  ) {
                    event.preventDefault();
                    setSuggestionsOpen(true);
                    setActiveSuggestion((index) =>
                      index < 0
                        ? key === "ArrowDown"
                          ? 0
                          : suggestions.length - 1
                        : (index +
                            (key === "ArrowDown" ? 1 : -1) +
                            suggestions.length) %
                          suggestions.length,
                    );
                  } else if (submitsPlainComposer(event.nativeEvent)) {
                    if (suggestionsOpen && suggestions[activeSuggestion]) {
                      event.preventDefault();
                      chooseSuggestion(suggestions[activeSuggestion]);
                    } else if (Platform.OS === "web") {
                      event.preventDefault();
                      sendRoom();
                    }
                  }
                }}
                onChangeText={(value) => {
                  setRecipient(value);
                  setSelected(undefined);
                  setSuggestionsOpen(true);
                  setActiveSuggestion(-1);
                }}
              />
            )}
          </View>
        </View>
        <Button disabled={query.busy || !validRecipient} onPress={sendRoom}>
          {query.busy ? "Sending…" : "Send invite"}
        </Button>
        {notice("room")}
      </View>
      {query.suggestions.error && (
        <Text style={styles.helper}>
          Could not load member suggestions. You can still enter an email.
        </Text>
      )}
      <View>
        <Text accessibilityRole="header" style={styles.recent}>
          Recent invites
        </Text>
        {notice("revoke")}
        {query.list.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading invitations" />
        )}
        {query.list.error && (
          <Button
            emphasis="link"
            onPress={() => {
              void query.list.mutate().catch(() => {});
            }}
          >
            Retry invitations
          </Button>
        )}
        {!query.list.error &&
          query.list.data?.invites.map((invite, index) => (
            <View
              key={invite.id}
              style={[styles.invite, index > 0 && styles.divider]}
            >
              {invite.recipient_user ? <UserIdentityChip name={invite.recipient_label} avatarUrl={invite.recipient_user.avatar_url} /> : <Text style={styles.recipient}>
                {invite.recipient_label || invite.email || "Invitee"}
              </Text>}
              {invite.link_path && <View style={layout.row}>
                <Button emphasis="link" onPress={() => void copyLink(invite.link_path!)}>Copy link</Button>
                <Button emphasis="link" disabled={linkBusy} onPress={() => void revokeLink(invite.id)}>
                  Revoke link
                </Button>
              </View>}
              {invite.link_path && copyFeedback?.path === invite.link_path && (
                <Text
                  accessibilityRole={copyFeedback.failed ? "alert" : undefined}
                  accessibilityLiveRegion="polite"
                  style={copyFeedback.failed ? styles.error : styles.helper}
                >
                  {copyFeedback.message}
                </Text>
              )}
              <View style={styles.metadata}>
                <Text style={[styles.helper, { textTransform: "capitalize" }]}>
                  {invite.status}
                  {invite.status === "used" && invite.used_at
                    ? ` ${inviteDate(invite.used_at)}`
                    : !invite.used_at && invite.expires_at
                      ? ` ${inviteDate(invite.expires_at)}`
                      : ""}
                </Text>
                <Text style={styles.helper}>
                  Created {inviteDate(invite.created_at)}
                </Text>
              </View>
            </View>
          ))}
        {query.list.data?.invites.length === 0 && (
          <Text style={styles.description}>No invites for this room yet.</Text>
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  target: { minHeight: 48, minWidth: 48 },
  selectedField: { ...layout.raisedInput, minHeight: 44, justifyContent: "center", paddingHorizontal: 8, borderWidth: 1, borderColor: tokens.border, borderRadius: tokens.radiusField },
  root: { gap: 24 },
  label: {
    fontFamily: "Lato",
    fontSize: 14,
    color: tokens.ink,
    marginBottom: 8,
  },
  form: { gap: 12 },
  formWide: { flexDirection: "row", alignItems: "flex-end", gap: 16 },
  grow: { flex: 1, minWidth: 0 },
  hostPanel: {
    borderWidth: 2,
    borderColor: tokens.fire,
    borderRadius: tokens.radius,
    backgroundColor: tokens.raisedSurface,
  },
  hostHeader: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  hostBody: { paddingVertical: 12, paddingHorizontal: 16 },
  hostTitle: { fontFamily: "BarlowCondensedSemibold", fontSize: 20, color: tokens.ink },
  description: {
    fontFamily: "Lato",
    fontSize: 14,
    color: tokens.inkMuted,
    paddingBottom: 16,
  },
  helper: { fontFamily: "Lato", fontSize: 12, color: tokens.inkMuted },
  error: { fontFamily: "Lato", fontSize: 12, color: tokens.danger },
  fieldHeading: { marginBottom: 8 },
  notice: { alignSelf: "flex-start", backgroundColor: tokens.invitationMeadowLight, color: tokens.ink, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontFamily: "Lato", fontSize: 14 },
  recent: { fontFamily: "Lato", fontSize: 16, color: tokens.ink },
  invite: { paddingVertical: 12, gap: 4 },
  divider: { borderTopWidth: 1, borderTopColor: tokens.border },
  recipient: { fontFamily: "LatoBold", fontSize: 16, color: tokens.ink },
  metadata: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
