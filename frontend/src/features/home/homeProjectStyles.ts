import { useResolvedTheme } from "../../hooks/useTheme";
import { StyleSheet } from "react-native";
import { tokens } from "../../styles/tokens";

/** Canonical Home, All Rooms, All Projects and share-picker list presentation. */
export const homeProjectStyles = StyleSheet.create({
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginLeft: 12,
    marginBottom: 6,
    minHeight: 23.4,
  },
  heading: {
    fontFamily: "LatoBold",
    fontSize: 18,
    lineHeight: 23.4,
    color: tokens.ink,
  },
  list: {
    backgroundColor: tokens.raisedSurface,
    borderRadius: 16,
    paddingHorizontal: 8,
    marginTop: 16,
    marginBottom: 16,
  },
  listRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 0,
    paddingVertical: 8,
    minHeight: 40,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: tokens.inkWash,
  },
});

/** Charcoal is the dark appearance; explicit overrides retain the comparison stories. */
export type EntryCardTreatment = "ringer" | "charcoal";
const treatments = StyleSheet.create({
  ringer: {
    backgroundColor: tokens.cardRing,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  charcoal: {
    backgroundColor: tokens.raisedSurface,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  row: {
    backgroundColor: tokens.raisedSurface,
    paddingHorizontal: 8,
    marginVertical: 2,
    borderRadius: 12,
    borderBottomWidth: 0,
  },
});
export function useEntryCardTreatment(requested?: EntryCardTreatment) {
  const theme = useResolvedTheme();
  return requested ?? (theme === "dark" ? "charcoal" : undefined);
}
export function useHomeListTreatment(requested?: EntryCardTreatment) {
  const treatment = useEntryCardTreatment(requested);
  return {
    treatment,
    list: [homeProjectStyles.list, treatment && treatments[treatment]],
    row: [homeProjectStyles.listRow, treatment && treatments.row],
  };
}

/** The same bright ring surrounds timeline and Wall entry cards. */
export const entryCardStyles = StyleSheet.create({
  ringer: {
    borderWidth: 4,
    borderColor: tokens.cardRing,
    backgroundColor: tokens.raisedSurface,
  },
});
