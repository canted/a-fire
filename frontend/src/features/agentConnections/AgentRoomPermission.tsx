import { ObjectIdentity } from "../../components/ObjectIdentity";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { RoomIcon } from "../../components/RoomIcon";
import { useRooms } from "../../hooks/useRooms";
import { layout } from "../../styles/layout";

/** The same optional resource consent for OAuth and manual connections. */
export function AgentRoomPermission({
  value,
  onChange,
  disabled,
}: {
  value?: number;
  onChange: (id?: number) => void;
  disabled?: boolean;
}) {
  const rooms = useRooms();
  const available = rooms.data?.rooms ?? [];
  return (
    <View style={styles.group}>
      <View style={styles.headingGroup}>
      <Text accessibilityRole="header" style={layout.appBarTitle}>
        Allow room sharing:
      </Text>
      <Text style={styles.description}>Optional</Text>
      </View>
      {rooms.isLoading && (
        <ActivityIndicator accessibilityLabel="Loading Rooms" />
      )}
      {rooms.error && (
        <Button
          disabled={disabled}
          emphasis="link"
          onPress={() => {
            void rooms.mutate().catch(() => {});
          }}
        >
          Retry loading Rooms
        </Button>
      )}
      {!rooms.error && (
        <ScrollView
          style={styles.choices}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          accessibilityLabel="Rooms available for sharing"
        >
          {available.map((room) => (
            <Checkbox
              key={room.id}
              label={room.name || "Room"}
              checked={value === Number(room.id)}
              disabled={disabled || rooms.isLoading}
              style={styles.choice}
              onChange={(checked) =>
                onChange(checked ? Number(room.id) : undefined)
              }
            >
              <ObjectIdentity icon={iconSize => <RoomIcon
                name={room.name || "Room"}
                avatarUrl={room.avatar_url}
                size={iconSize}
              />} style={layout.grow}>
                {room.name || "Room"}
              </ObjectIdentity>
            </Checkbox>
          ))}
          {!rooms.isLoading && !available.length && (
            <Text style={layout.muted}>No Rooms available.</Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: 4 },
  headingGroup: { gap: 0 },
  choices: { maxHeight: 44 * 5.5, flexGrow: 0 },
  choice: { minHeight: 44, paddingVertical: 8, borderRadius: 0 },
  description: { ...layout.muted, fontSize: 14, lineHeight: 20 },
});
