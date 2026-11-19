import { useState } from "react";
import { View } from "react-native";
import { AutocompleteMatch } from "./AutocompleteMatch";

export default { title: "Expo/Interface/Autocomplete matches", component: AutocompleteMatch };

const rooms = [{ id: 1, name: "Glassblowers" }, { id: 2, name: "Field recordings" }];
function Matches({ context }: { context: "mention" | "chips" | "text" }) {
  const [active, setActive] = useState(0);
  return <View style={{ maxWidth: 360 }}>
    {["Mira Stone", "Alexandra Winters", "Rowan"].map((label, index) => (
      <AutocompleteMatch key={label} person label={label} active={active === index}
        accessibilityLabel={label} onPress={() => setActive(index)}
        rooms={context === "chips" ? rooms.slice(0, index === 1 ? 2 : 1) : undefined}
        subtitle={context === "text" ? rooms.slice(0, index === 1 ? 2 : 1).map(room => room.name).join(", ") : undefined} />
    ))}
  </View>;
}

export const Mentions = () => <Matches context="mention" />;
export const InviteRoomChips = () => <Matches context="chips" />;
export const InviteRoomTextComparison = () => <Matches context="text" />;
