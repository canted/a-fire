import { StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/Icon";
import { tokens } from "../../styles/tokens";

export type StatementTreatment = "float" | "gutter" | "above";
export type ArtistStatementProps = { text: string; treatment?: StatementTreatment; previewLines?: number; quoteSize?: number; quoteColor?: string };

/** Native fallback keeps the same content; browser text flow lives in the web adapter. */
export function ArtistStatement({ text, treatment = "float", previewLines, quoteSize, quoteColor = tokens.artistStatementQuote }: ArtistStatementProps) {
  return <View style={[styles.root, treatment !== "above" && styles.row]}>
    <View style={styles.quote}><Icon name="quotesFill" size={quoteSize ?? (treatment === "above" ? 28 : 24)} color={quoteColor} /></View>
    <Text numberOfLines={previewLines} style={styles.text}>{text}</Text>
  </View>;
}
const styles = StyleSheet.create({
  root: { gap: 6 },
  row: { flexDirection: "row", alignItems: "flex-start" },
  quote: { transform: [{ rotate: "180deg" }] },
  text: { flexShrink: 1, fontFamily: "Lato", fontStyle: "italic", fontSize: 16, lineHeight: 24, color: tokens.ink },
});
