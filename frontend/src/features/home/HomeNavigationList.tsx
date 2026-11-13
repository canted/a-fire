import type { ReactNode } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { ObjectIdentity } from "../../components/ObjectIdentity";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";
import {
  useHomeListTreatment,
  type EntryCardTreatment,
} from "./homeProjectStyles";

export type HomeNavigationItem = {
  id: string;
  name: string;
  icon: (size: number) => ReactNode;
  status?: string;
  accessibilityLabel?: string;
};

/** Room and Project listings share every row and frame; only scrolling differs. */
export function HomeNavigationList({
  items,
  onOpen,
  treatment,
  scrollable = false,
  accessibilityLabel,
  empty,
}: {
  items: HomeNavigationItem[];
  onOpen: (id: string) => void;
  treatment?: EntryCardTreatment;
  scrollable?: boolean;
  accessibilityLabel?: string;
  empty?: ReactNode;
}) {
  const appearance = useHomeListTreatment(treatment);
  const renderRow = (item: HomeNavigationItem, index: number) => (
    <Button
      key={item.id}
      emphasis="ghost"
      accessibilityLabel={item.accessibilityLabel}
      style={[
        ...appearance.row,
        styles.row,
        {
          borderColor:
            appearance.treatment === "ringer"
              ? tokens.cardRing
              : tokens.raisedSurface,
          borderTopWidth: index === 0 ? 4 : 2,
          borderBottomWidth: index === items.length - 1 ? 4 : 2,
          borderTopLeftRadius: index === 0 ? 16 : 0,
          borderTopRightRadius: index === 0 ? 16 : 0,
          borderBottomLeftRadius: index === items.length - 1 ? 16 : 0,
          borderBottomRightRadius: index === items.length - 1 ? 16 : 0,
        },
      ]}
      onPress={() => onOpen(item.id)}
    >
      <ObjectIdentity icon={item.icon} style={layout.grow}>
        {item.name}
      </ObjectIdentity>
      {item.status && <Text style={layout.muted}>{item.status}</Text>}
      <Icon name="caretRight" size={16} />
    </Button>
  );
  return scrollable ? (
    <FlatList
      accessibilityLabel={accessibilityLabel}
      data={items}
      keyExtractor={(item) => item.id}
      style={layout.grow}
      contentContainerStyle={styles.scrollContent}
      renderItem={({ item, index }) => renderRow(item, index)}
      ListEmptyComponent={empty ? <>{empty}</> : null}
    />
  ) : (
    <View accessibilityLabel={accessibilityLabel} style={styles.list}>
      {items.map(renderRow)}
      {!items.length && empty}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { marginVertical: 16 },
  scrollContent: {
    paddingTop: 16,
    paddingBottom: tokens.viewportContentClearance,
  },
  row: {
    marginVertical: 0,
    backgroundColor: tokens.raisedSurface,
    paddingHorizontal: 8,
    borderLeftWidth: 4,
    borderRightWidth: 4,
  },
});
