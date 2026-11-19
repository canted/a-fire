import { StyleSheet } from "react-native";
import { tokens } from "./tokens";
const appBar = { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 0 } as const;
export const layout = StyleSheet.create({
  raisedInput: { backgroundColor: tokens.raisedSurface },
  floatingClose: { zIndex: 3, backgroundColor: tokens.raisedSurface, position: "absolute", top: 4, right: 4, width: 44, height: 44, minHeight: 44, padding: 0, borderRadius: 22 },
  page: { flex: 1, backgroundColor: tokens.surface },
  content: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    paddingHorizontal: tokens.gutter,
  },
  audioClearance: { paddingBottom: tokens.viewportContentClearance },
  unseenDot: { position: "absolute", top: -4, left: -4, width: 9, height: 9, borderRadius: 4.5, backgroundColor: tokens.bright, zIndex: 2 },
  unseenReplyPill: { backgroundColor: tokens.bright, color: tokens.ink, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1, fontFamily: "Lato", fontSize: 11, textDecorationLine: "none" },
  unseenBadge: { color: tokens.ink, backgroundColor: tokens.bright, borderRadius: 10, paddingHorizontal: 6, fontFamily: "Lato", fontSize: 12 },
  section: { paddingVertical: tokens.gap, gap: tokens.gap },
  appBar: { ...appBar, height: tokens.appBarHeight },
  roomAppBar: { ...appBar, minHeight: tokens.roomAppBarHeight },
  // Matches Room navigation: a filled surface, with no ring in the artwork.
  appBarBack: {
    width: 40,
    height: 40,
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderRadius: 22,
    backgroundColor: tokens.raisedSurface,
  },
  appBarBackOnPaper: { backgroundColor: tokens.surfaceMuted },
  appBarTitle: {
    color: tokens.ink,
    fontSize: 18,
    fontFamily: "PoppinsSemibold",
    flex: 1,
    minWidth: 0,
  },
  // Page and section headings use Poppins; app-object names use Barlow.
  pageTitle: {
    color: tokens.ink,
    fontSize: tokens.titleSize,
    fontFamily: "PoppinsSemibold",
  },
  objectName: {
    color: tokens.ink,
    fontSize: tokens.titleSize,
    fontFamily: "BarlowCondensedSemibold",
  },
  text: {
    color: tokens.ink,
    fontSize: tokens.bodySize,
    fontFamily: "Lato",
    lineHeight: 24,
  },
  muted: {
    color: tokens.muted,
    fontSize: tokens.bodySize,
    fontFamily: "Lato",
    lineHeight: 24,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: tokens.gutter,
  },
  toolbarControls: { paddingBottom: tokens.toolbarControlPadding },
  toolbarIconSlot: { width: 48, minHeight: 48, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  toolbarIconTarget: { width: 44, height: 44, minHeight: 44, minWidth: 44, paddingHorizontal: 0, paddingVertical: 0 },
  toolbarIconCircle: { width: 32, height: 32, borderRadius: 16, backgroundColor: "transparent", alignItems: "center", justifyContent: "center" },
  entryFab: { width: 56, height: 56, padding: 0 },
  grow: { flex: 1 },
});
