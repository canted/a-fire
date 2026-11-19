import type { ReactNode, Ref } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { layout } from "../../styles/layout";
import { ObjectName, identitySizes } from "../../components/ObjectIdentity";
import { UserIdentity } from "../../components/UserIdentity";
import { RoomIdentityChip } from "../rooms/RoomIdentityChip";
import { tokens } from "../../styles/tokens";

/** Anchored to the input wrapper so suggestions never resize the composer or form. */
export function AutocompletePanel({ children, label, closeLabel, onClose, scrollRef }: {
  children: ReactNode;
  label: string;
  closeLabel: string;
  onClose: () => void;
  scrollRef?: Ref<ScrollView>;
}) {
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.heading}>{label}</Text>
        <Button emphasis="ghost" style={[layout.floatingClose, styles.close]} accessibilityLabel={closeLabel} onPress={onClose}>
          <Icon name="x" size={18} />
        </Button>
      </View>
      <ScrollView ref={scrollRef} accessibilityLabel={label} keyboardShouldPersistTaps="always"
        style={styles.scroll} contentContainerStyle={styles.results}>
        {children}
      </ScrollView>
    </View>
  );
}

export function AutocompleteMatch({ label, person, avatarUrl, rooms, subtitle, active, accessibilityLabel, onPress }: {
  label: string;
  person: boolean;
  avatarUrl?: string | null;
  rooms?: Array<{ id: number; name: string | null }>;
  subtitle?: string | null;
  active: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const indentChips = person && Boolean(rooms?.length);
  return (
    <Button emphasis="bare" accessibilityLabel={accessibilityLabel} onPress={onPress}
      style={[styles.row, indentChips && styles.indentedRow, active && styles.active]}>
      <View style={[styles.identity, indentChips && styles.leadingIdentity]}>
        {person ? <UserIdentity username={label} avatarUrl={avatarUrl} size="small" />
          : <ObjectName size="small">{label}</ObjectName>}
      </View>
      {rooms?.map(room => <RoomIdentityChip key={room.id} name={room.name?.trim() || "Room"} />)}
      {subtitle && !(person && subtitle === "User") && <Text style={styles.detail}>{subtitle}</Text>}
    </Button>
  );
}

const chipIndent = identitySizes.small.iconSize + identitySizes.small.gap;
const styles = StyleSheet.create({
  panel: { position: "absolute", bottom: "100%", left: 0, right: 0, zIndex: 4, marginBottom: 6,
    minHeight: 52, backgroundColor: tokens.raisedSurface, borderRadius: 12,
    boxShadow: "0 8px 24px rgba(26,37,39,0.18)" },
  scroll: { maxHeight: 228 },
  header: { height: 44, justifyContent: "center", paddingLeft: 16 },
  close: { top: 0 },
  heading: { fontFamily: "LatoBold", fontSize: 12, color: tokens.inkMuted },
  results: { paddingHorizontal: 8, paddingBottom: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-start", alignItems: "center",
    gap: 6, minHeight: 36, paddingVertical: 4, paddingHorizontal: 8 },
  indentedRow: { paddingStart: 8 + chipIndent },
  leadingIdentity: { marginStart: -chipIndent },
  identity: { maxWidth: "100%" },
  detail: { fontFamily: "Lato", fontSize: 12, color: tokens.inkMuted },
  active: { backgroundColor: tokens.coolSoft, borderRadius: 8 },
});
