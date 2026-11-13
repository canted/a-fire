import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  ObjectIdentity,
  identitySizes,
  type IdentitySize,
} from "./ObjectIdentity";
import { UserAvatar } from "./UserAvatar";
import { UserIdentity } from "./UserIdentity";
import { RoomIcon } from "./RoomIcon";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { MemberProfileHeader } from "../features/members/MemberProfileHeader";
import { ProjectIcon } from "../features/projects/ProjectIcon";
import { layout } from "../styles/layout";

export default {
  title: "Expo/Interface/Object identity",
  component: ObjectIdentity,
};

function Fixture({ long = false }: { long?: boolean }) {
  const [selected, setSelected] = useState(false);
  const room = long
    ? "A Room for field recordings and unfinished sketches from the residency"
    : "Studio";
  const project = long
    ? "Field recordings and unfinished sketches from the residency"
    : "Daily music";
  const username = long
    ? "Alexandra with a deliberately long display name"
    : "Alex";
  return (
    <View style={[layout.content, layout.section]}>
      <Button
        emphasis="ghost"
        style={styles.row}
        selected={selected}
        onPress={() => setSelected((value) => !value)}
        accessibilityLabel={`Select ${room}`}
      >
        <ObjectIdentity
          icon={(iconSize) => <RoomIcon name={room} size={iconSize} />}
          numberOfLines={1}
          style={layout.grow}
        >
          {room}
        </ObjectIdentity>
        <Icon name={selected ? "checkBold" : "caretRight"} size={16} />
      </Button>
      <View style={styles.row}>
        <ObjectIdentity
          icon={(iconSize) => <ProjectIcon name={project} size={iconSize} />}
          numberOfLines={1}
          style={layout.grow}
        >
          {project}
        </ObjectIdentity>
        <Text style={layout.muted}>Invited</Text>
      </View>
      <UserIdentity username={username} />
      <MemberProfileHeader
        username={username}
        profileLine="Making music and collecting sounds"
        isCurrentUser
        onEdit={() => setSelected(true)}
      />
      <Text accessibilityLiveRegion="polite" style={layout.muted}>
        {selected ? "Selected" : "Choose the Room above"}
      </Text>
    </View>
  );
}
export const Names = () => <Fixture />;
export const LongNames = () => <Fixture long />;
export function SizeScale() {
  return (
    <View style={[layout.content, layout.section]}>
      {(Object.keys(identitySizes) as IdentitySize[]).map((size) => (
        <View key={size} style={layout.section}>
          <Text style={layout.muted}>{size}</Text>
          <ObjectIdentity
            size={size}
            icon={(iconSize) => <RoomIcon name="Studio" size={iconSize} />}
          >
            Studio
          </ObjectIdentity>
          <ObjectIdentity
            size={size}
            icon={(iconSize) => (
              <ProjectIcon name="Daily music" size={iconSize} />
            )}
          >
            Daily music
          </ObjectIdentity>
          <ObjectIdentity
            size={size}
            weight="bold"
            icon={(iconSize) => <UserAvatar username="Alex" size={iconSize} />}
          >
            Alex
          </ObjectIdentity>
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
});
