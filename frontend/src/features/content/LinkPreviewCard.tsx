import { useId, useState } from "react";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { EntryLinkPreview } from "../../lib/entryLinkPreviews";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { AppImage } from "../../components/AppImage";
import { useLinkPreview } from "../../hooks/useLinkPreview";
import { useContentLink } from "../../hooks/useContentLink";
import { externalPreviewUrl } from "../../lib/linkPreviewDetection";
import { tokens } from "../../styles/tokens";
import { layout } from "../../styles/layout";

/** A reference card; resolving metadata never creates an entry or uploads media. */
export function LinkPreviewCard({ url, compact = false }: { url: string | null; compact?: boolean }) {
  const query = useLinkPreview(url);
  const links = useContentLink();
  const external = externalPreviewUrl(url);
  if (!external) return null;
  const preview = !query.error && query.data?.status === "ready" ? query.data : undefined;
  return <Button emphasis="bare" style={styles.card} onPress={() => void links.open(external)} accessibilityLabel={preview?.title || external}>
    {!compact && preview?.image_url && <View style={styles.image}><AppImage src={preview.image_url} alt="" tiled /></View>}
    <View style={styles.copy}>
      <Text style={layout.muted} numberOfLines={1}>{preview?.site_name || new URL(external).hostname}</Text>
      <Text style={layout.text} numberOfLines={2}>{preview?.title || external}</Text>
      {!compact && preview?.description && <Text style={layout.muted} numberOfLines={2}>{preview.description}</Text>}
      {query.isLoading && <Text style={layout.muted}>Loading preview…</Text>}
    </View>
  </Button>;
}
const styles = StyleSheet.create({
  card: { alignItems: "stretch", backgroundColor: tokens.raisedSurface, borderRadius: 12, overflow: "hidden", padding: 0 },
  image: { height: 120 },
  copy: { padding: 10, gap: 4 },
});


/** Saved Entry metadata is immutable; rendering never resolves or refreshes it. */
export function EntryLinkPreviewTile({ item, interactive = true, compact = false, onOpen }: { item: EntryLinkPreview; interactive?: boolean; compact?: boolean; onOpen?: () => void }) {
  const gradientId = useId().replace(/:/g, "");
  const [tileHeight, setTileHeight] = useState(0);
  const [copyHeight, setCopyHeight] = useState(0);
  const domain = new URL(item.url).hostname;
  const preview = item.preview;
  const fadeEnd = Math.max(0, tileHeight - copyHeight);
  const copy = <View style={[tileStyles.copy, compact && tileStyles.compactCopy]} onLayout={event => setCopyHeight(event.nativeEvent.layout.height)}>
    {!compact && <Text numberOfLines={3} style={[tileStyles.title, preview?.image_url && tileStyles.onImage]}>{preview?.title || domain}</Text>}
    <Text numberOfLines={1} style={[tileStyles.domain, preview?.image_url && tileStyles.onImage]}>{domain}</Text>
  </View>;
  const body = <View style={tileStyles.surface} onLayout={event => setTileHeight(event.nativeEvent.layout.height)}>
    {preview?.image_url && <View style={StyleSheet.absoluteFill}><AppImage src={preview.image_url} alt="" tiled /></View>}
    {preview?.image_url && tileHeight > 0 && copyHeight > 0 && <Svg pointerEvents="none" aria-hidden style={tileStyles.shade} width="100%" height={Math.ceil(tileHeight) + 1}>
      <Defs><LinearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={0} y1={fadeEnd - tileHeight / 4} x2={0} y2={fadeEnd}>
        <Stop offset="0" stopColor="#000000" stopOpacity={0} />
        <Stop offset="1" stopColor="#000000" stopOpacity={0.65} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
    </Svg>}
    {copy}
  </View>;
  return interactive ? <Button emphasis="bare" style={tileStyles.button} accessibilityLabel={`Preview ${preview?.title || domain}`} onPress={() => onOpen?.()}>{body}</Button> : body;
}

/** Discord-style reference metadata inside the existing full-screen media viewer. */
export function EntryLinkPreviewDetail({ item, interactive = true }: { item: EntryLinkPreview; interactive?: boolean }) {
  const links = useContentLink();
  const preview = item.preview;
  const domain = new URL(item.url).hostname;
  return <View style={tileStyles.expanded}>
    <View style={tileStyles.site}>
      {preview?.favicon_url && <View style={tileStyles.favicon}><AppImage interactive={interactive} src={preview.favicon_url} alt="" tiled /></View>}
      <Text style={layout.muted}>{preview?.site_name || domain}</Text>
    </View>
    <Text accessibilityRole="header" style={tileStyles.expandedTitle}>{preview?.title || item.url}</Text>
    {preview?.description && <Text style={layout.text}>{preview.description}</Text>}
    {preview?.image_url && <View style={tileStyles.largeImage}><AppImage interactive={interactive} src={preview.image_url} alt="" tiled /></View>}
    <Text selectable style={layout.muted}>{item.url}</Text>
    <Button disabled={!interactive} onPress={() => void links.open(item.url)}>Open website</Button>
    {links.error && <Text accessibilityRole="alert" style={layout.muted}>{links.error}</Text>}
  </View>;
}
const tileStyles = StyleSheet.create({
  button: { width: '100%', height: '100%', padding: 0, paddingHorizontal: 0, paddingVertical: 0, alignItems: 'stretch' },
  surface: { flex: 1, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: tokens.raisedSurface, justifyContent: 'flex-end' },
  // Overscan the SVG below fractional tile edges; the surface clips it to the image.
  shade: { position: 'absolute', top: 0, left: 0 },
  copy: { padding: 12, gap: 4 },
  compactCopy: { padding: 8 },
  title: { fontFamily: 'LatoBold', fontSize: 16, lineHeight: 21, color: tokens.ink },
  domain: { fontFamily: 'Lato', fontSize: 12, lineHeight: 16, color: tokens.ink },
  onImage: { color: '#ffffff' },
  expanded: { gap: 12, padding: 20, backgroundColor: tokens.raisedSurface, borderRadius: 12 },
  site: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  favicon: { width: 20, height: 20 },
  largeImage: { aspectRatio: 1.8, borderRadius: 12, overflow: 'hidden' },
  expandedTitle: { fontFamily: 'LatoBold', fontSize: 22, lineHeight: 28, color: tokens.ink },
});
