import { ObjectName } from "../../components/ObjectIdentity";
import { Button } from "../../components/Button";
import { UserIdentityName } from "../../components/UserIdentity";
import { MessageActions } from "./MessageActions";
import { MessageContent } from "./MessageContent";
import { formatChatTimestamp, parseTimestamp } from "../../lib/time";
import { RoomExposure } from "../../hooks/useRoomExposure";
import { memo, useCallback, useContext, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { RoomMessage } from "../../lib/api/room";
import type { VirtualMessageGroup } from "../../lib/messageGroups";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";
import { AuthorStripe } from "./AuthorStripe";
export { AuthorStripe } from "./AuthorStripe";
export const MessageGroup = memo(function MessageGroup({
  group,
  last = false,
  room,
  canSaveMessage = false,
  showDestinations = true,
  rowPrefix = "chat",
  unseenIds,
  renderActions,
  headerAction,
  replySave,
  surface = "paper",
  style,
}: {
  style?: import("react-native").StyleProp<import("react-native").ViewStyle>;
  surface?: "paper" | "surface";
  replySave?: { save(id: number): void; busy: boolean };
  renderActions?: (message: RoomMessage) => ReactNode;
  headerAction?: ReactNode;
  showDestinations?: boolean;
  rowPrefix?: string;
  unseenIds?: ReadonlySet<number>;
  room?: string;
  canSaveMessage?: boolean;
  last?: boolean;
  group: VirtualMessageGroup<RoomMessage>;
}) {
  const first = group.entries[0];
  const name =
    first.author?.display_username ||
    first.masked_author?.display_username ||
    "Room member";
  if (first.round_event)
    return (
      <MessageExposure id={first.id} group={group.key}>
        <MessageContent room={room} message={first} />
      </MessageExposure>
    );
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: surface === "paper" ? tokens.raisedSurface : tokens.surface },
        group.continuation && styles.continuation,
        group.continues && styles.continues,
        last && { marginBottom: 0 },
        style,
      ]}
    >
      {group.entries.some(item => unseenIds?.has(item.id)) && <View pointerEvents="none" accessibilityRole="image" accessibilityLabel="Unseen replies" testID={`unseen-replies-${group.key}`} style={layout.unseenDot} />}
      <AuthorStripe
        name={name}
        avatarUrl={first.author?.avatar_url}
        continuation={group.continuation}
        continues={group.continues}
      />
      <View style={styles.messages}>
        {group.entries.map((item, index) => (
          <MessageExposure
            prefix={rowPrefix}
            key={item.id}
            id={item.id}
            group={group.key}
          >
            {!group.continuation && index === 0 && (
              <View style={styles.header}>
                <ObjectName weight="bold" style={styles.author}>{name}</ObjectName>
                <Text style={styles.time}>
                  {parseTimestamp(item.created_at)
                    ? formatChatTimestamp(new Date(item.created_at))
                    : ""}
                </Text>
                {headerAction && <View style={styles.headerAction}>{headerAction}</View>}
              </View>
            )}
            {(canSaveMessage && room && item.kind === "message") || replySave ? (
              <MessageActions
                room={room}
                message={item}
                onSave={replySave ? () => replySave.save(item.id) : undefined}
                saveLabel={replySave ? "Save reply to source entry" : undefined}
                saveDisabled={replySave?.busy}
              >
                <MessageContent
                  room={room}
                  message={item}
                  showDestinations={showDestinations}
                />
              </MessageActions>
            ) : (
              <MessageContent
                room={room}
                message={item}
                showDestinations={showDestinations}
              />
            )}
            {renderActions?.(item)}
          </MessageExposure>
        ))}
      </View>
    </View>
  );
});
export function MessageExposure({
  id,
  group,
  children,
  prefix = "chat",
}: {
  prefix?: string;
  id: number;
  group: string;
  children: React.ReactNode;
}) {
  const register = useContext(RoomExposure);
  const ref = useCallback(
    (node: View | null) => register(id, node, group),
    [id, group, register],
  );
  return (
    <View ref={ref} collapsable={false} nativeID={`${prefix}-${id}`}>
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    padding: 4,
    gap: 8,
    borderRadius: 20,
    marginBottom: 16,
  },
  continuation: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    paddingTop: 0,
  },
  continues: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingBottom: 0,
    marginBottom: 0,
  },
  messages: { flex: 1, paddingVertical: 4, gap: 8 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 7.2,
    marginBottom: 4.8,
  },
  headerAction: { marginLeft: "auto", alignSelf: "center" },
  author: {
    fontSize: 18.9,
    color: tokens.ink,
  },
  time: { fontFamily: "Lato", fontSize: 12, color: tokens.muted },
});

/** Compact saved-feedback preview shared by Wall history and Project timelines. */
export function SavedReplyPreview({ author, avatarUrl, text, onPress, stripeSize = "compact", size = "compact" }: { author: string; avatarUrl?: string | null; text: string; onPress: () => void; stripeSize?: "compact" | "wall" | "savedReply"; size?: "compact" | "standard" }) {
  return <Button emphasis="bare" style={[savedReplyStyles.button, size === "standard" && savedReplyStyles.standardButton]} accessibilityLabel={`Read ${author}'s feedback`} onPress={onPress}>
    <View style={savedReplyStyles.row}>
      <AuthorStripe name={author} avatarUrl={avatarUrl} size={stripeSize} />
      <Text style={[savedReplyStyles.text, size === "standard" && savedReplyStyles.standardText]} numberOfLines={2}>
        <UserIdentityName username={author} size={size === "standard" ? "standard" : "small"} compact inline />{"\u2002"}{text}
      </Text>
    </View>
  </Button>;
}
const savedReplyStyles = StyleSheet.create({
  standardButton: { minHeight: 44, paddingHorizontal: 0, paddingVertical: 0 },
  standardText: layout.text,
  button: { minHeight: 0, padding: 4, paddingHorizontal: 4, paddingVertical: 4, alignItems: "stretch" },
  row: { flexDirection: "row", gap: 6, alignItems: "stretch" },
  text: { flex: 1, minWidth: 0, fontFamily: "Lato", fontSize: 12, lineHeight: 17, color: tokens.ink },
});
