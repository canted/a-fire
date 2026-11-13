import { ScrollView, StyleSheet, Text, View } from "react-native";
import { WallMember } from "./WallMember";
import { selectWallProcess, type WallProcessEntry } from "./selectWallProcess";
import type { StatementTreatment } from "../../content/ArtistStatement";
import { tokens } from "../../../styles/tokens";

export default { title: "Expo/Wall/Artist statement", component: WallMember };
const entry: WallProcessEntry = {
  id: "statement-study", project: "River studies", date: "2026-11-02", dateLabel: "Nov 2",
  statement: "I’m trying to leave more of the paper visible and let the darker marks do less. Does the open sky feel unfinished, or does it give this enough room to breathe?",
  entry: { format: "mixed_media", format_data: { title: "Leaving the sky unfinished" }, content: { type: "doc", content: [
    { type: "image", attrs: { src: "/wall-study.jpg", alt: "A painted landscape study", width: 843, height: 1116 } },
    { type: "paragraph", content: [{ type: "text", text: "A cooler palette, with a little space left for the light." }] },
  ] } },
};
const options = [
  { treatment: "float", title: "Wrapped quote", description: "The text flows around a large opening mark." },
  { treatment: "gutter", title: "Quote in the margin", description: "A steady left margin keeps the statement together." },
  { treatment: "above", title: "Opening quote", description: "A larger mark gives the words a little breathing room." },
] as const;
function Comparison({ mobile = false }: { mobile?: boolean }) {
  return <View style={[styles.page, mobile && styles.mobile]}>
    <Text style={styles.heading}>Artist statement</Text>
    <Text style={styles.description}>Three quote treatments in the existing Wall. Select a statement to read it in full.</Text>
    <View style={styles.options}>{options.map(option => <View key={option.treatment} style={styles.option}>
      <Text style={styles.title}>{option.title}</Text>
      <Text style={styles.description}>{option.description}</Text>
      <WallMember artist="Alex" slots={selectWallProcess([entry])} statementTreatment={option.treatment} />
    </View>)}</View>
  </View>;
}
export const ThreeTreatments = () => <Comparison />;
export const MobileComparison = () => <Comparison mobile />;
function Single({ treatment }: { treatment: StatementTreatment }) {
  return <View style={styles.single}><WallMember artist="Alex" slots={selectWallProcess([entry])} statementTreatment={treatment} /></View>;
}
export const WrappedQuote = () => <Single treatment="float" />;
export const QuoteInTheMargin = () => <Single treatment="gutter" />;
export const OpeningQuote = () => <Single treatment="above" />;
const styles = StyleSheet.create({
  page: { padding: 24, gap: 12, maxWidth: 1000, width: "100%", alignSelf: "center" },
  mobile: { maxWidth: 390 },
  heading: { fontFamily: "Poppins", fontSize: 24, color: tokens.ink },
  description: { fontFamily: "Lato", fontSize: 14, lineHeight: 20, color: tokens.muted },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 28, marginTop: 16, alignItems: "flex-start" },
  option: { flexGrow: 1, flexBasis: 240, maxWidth: 300, gap: 12 },
  title: { fontFamily: "LatoBold", fontSize: 16, color: tokens.ink },
  single: { width: "100%", maxWidth: 230, padding: 16, alignSelf: "center" },
});

const quoteColors = [
  { name: "Warm gray", color: tokens.muted },
  { name: "Aqua", color: tokens.aqua },
  // Equal RGB blend of palette aqua (#3aa8be) and warm gray (#6f6a64).
  { name: "Blue-gray", color: tokens.artistStatementQuote },
  { name: "Charcoal", color: tokens.charcoal },
];
export function ColorComparison() {
  return <View style={colorStyles.page}>
    <Text style={styles.heading}>Quote colors</Text>
    <Text style={styles.description}>Warm gray and aqua beside a 50/50 blend of the two and the existing charcoal. Only the quote icon color changes.</Text>
    <ScrollView horizontal contentContainerStyle={colorStyles.row}>
      {quoteColors.map(option => <View key={option.name} style={colorStyles.column}>
        <Text style={styles.title}>{option.name}</Text>
        <WallMember artist="Alex" slots={selectWallProcess([entry])} statementQuoteColor={option.color} />
      </View>)}
    </ScrollView>
  </View>;
}
const colorStyles = StyleSheet.create({
  page: { padding: 24, gap: 16, width: "100%", maxWidth: 1120, alignSelf: "center" },
  row: { gap: 12, paddingBottom: 16, flexGrow: 1, minWidth: 580 },
  column: { flex: 1, width: 0, minWidth: 136, gap: 16 },
});
