import { HomeNavigationList } from "../home/HomeNavigationList";
import { ActivityIndicator, Text, View } from "react-native";
import { ViewportShell } from "../../components/ViewportShell";
import { Button } from "../../components/Button";
import { RoomIcon } from "../../components/RoomIcon";
import { Icon } from "../../components/Icon";
import { useRooms } from "../../hooks/useRooms";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { layout } from "../../styles/layout";
import { type EntryCardTreatment } from "../home/homeProjectStyles";

export function AllRoomsScreen() {
  const rooms = useRooms();
  const navigation = useRoomNavigation();
  return (
    <ViewportShell>
      <View style={[layout.content, layout.appBar]}>
        <Button
          style={layout.appBarBack}
          hitSlop={4}
          accessibilityLabel="Back to Home"
          size="icon"
          emphasis="bare"
          onPress={navigation.home}
        >
          <Icon name="caretLeft" size={24} />
        </Button>
        <Text accessibilityRole="header" style={layout.appBarTitle}>
          All Rooms
        </Text>
        <Button
          emphasis="bare"
          accessibilityLabel="New Room"
          onPress={() => navigation.destination("/app/rooms/new")}
        >
          <Icon name="plusBold" size={20} />
        </Button>
      </View>
      {rooms.isLoading && (
        <ActivityIndicator accessibilityLabel="Loading rooms" />
      )}
      {rooms.error ? (
        <View style={[layout.content, layout.section]}>
          <Text accessibilityRole="alert" style={layout.text}>
            Could not load rooms.
          </Text>
          <Button
            onPress={() => {
              void rooms.mutate().catch(() => {});
            }}
          >
            Retry rooms
          </Button>
        </View>
      ) : (
        <View style={[layout.content, { flex: 1 }]}>
          <RoomList
            rooms={rooms.data?.rooms ?? []}
            loading={rooms.isLoading}
            onOpen={(id) => navigation.enter(id)}
          />
        </View>
      )}
    </ViewportShell>
  );
}

/** The clearance scrolls with the rows instead of cropping the viewport. */
export function RoomList({
  rooms,
  loading = false,
  onOpen,
  treatment,
}: {
  rooms: NonNullable<ReturnType<typeof useRooms>["data"]>["rooms"];
  loading?: boolean;
  onOpen: (id: string) => void;
  treatment?: EntryCardTreatment;
}) {
  return (
    <HomeNavigationList
      items={rooms.map((room) => ({
        id: String(room.id),
        name: room.name || "Room",
        accessibilityLabel: `Enter ${room.name || "Room"}`,
        icon: (size) => (
          <RoomIcon
            avatarUrl={room.avatar_url}
            name={room.name || "Room"}
            size={size}
          />
        ),
      }))}
      onOpen={onOpen}
      treatment={treatment}
      scrollable
      accessibilityLabel="All Rooms"
      empty={
        !loading ? (
          <Text style={layout.muted}>You are not part of any rooms yet.</Text>
        ) : undefined
      }
    />
  );
}
