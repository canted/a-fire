import { Children, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { mediaMosaic } from "../../lib/mediaMosaic";
import { tokens } from "../../styles/tokens";

/** Native projection retains the portable mosaic's placement contract. */
export function HomeRoomTiles({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(0);
  const items = Children.toArray(children);
  const placements = mediaMosaic(items.length);
  const unit = Math.max(0, (width - 12) / 4);
  const rows = Math.max(0, ...placements.map(tile => tile.y + tile.height));
  return <View style={styles.frame}>
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={[styles.grid, { height: rows * (unit + 4) - 4 }]}>
      {items.map((child, index) => {
        const tile = placements[index];
        return <View key={index} style={[styles.tile, {
          left: tile.x * (unit + 4), top: tile.y * (unit + 4),
          width: tile.width * (unit + 4) - 4, height: tile.height * (unit + 4) - 4,
        }]}>{child}</View>;
      })}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  frame: { padding: 4, borderRadius: 20, backgroundColor: tokens.cardRing, overflow: "hidden" },
  grid: { borderRadius: 16, overflow: "hidden" },
  tile: { position: "absolute", borderRadius: 4, overflow: "hidden" },
});
