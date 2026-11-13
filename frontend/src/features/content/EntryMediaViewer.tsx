import { DocumentEntryContext } from "./DocumentContext";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { AppImage } from "../../components/AppImage";
import { ViewportShell } from "../../components/ViewportShell";
import { AudioTimelineDiscussion, type AudioTimelineDiscussionProps } from "./AudioTimelineDiscussion";
import { PersistedAudioDiscussion } from "./PersistedAudioDiscussion";
import { DocumentMedia } from "./DocumentMedia";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { useRoomOverlayDismiss } from "../../hooks/useRoomOverlayDismiss";
import { entryMediaItems } from "../../lib/entryMediaItems";
import { EntryLinkPreviewDetail } from "./LinkPreviewCard";
import type { ProjectEntry } from "../../lib/api/projectEntries";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";

export function EntryMediaViewer({ entry, mediaIndex = 0, loading = false, retry, audioDiscussion, onClose: close }: {
  entry?: Pick<ProjectEntry, "content" | "format" | "format_data"> & { id?: number; created_at?: string };
  audioDiscussion?: AudioTimelineDiscussionProps & { duration: number };
  mediaIndex?: number;
  loading?: boolean;
  retry?: () => void;
  onClose: () => void;
}) {
  useRoomOverlayDismiss(true, close);
  const reduced = useReducedMotion();
  const viewport = useWindowDimensions();
  const [width, setWidth] = useState(viewport.width);
  const [active, setActive] = useState(0);
  const track = useRef<ScrollView>(null);
  const slides = useRef(new Map<number, ScrollView>());
  const revealComment = useMemo(() => new Map<number, () => void>(), [reduced]);
  const reveal = (index: number) => {
    let callback = revealComment.get(index);
    if (!callback) {
      callback = () => slides.current.get(index)?.scrollToEnd({ animated: !reduced });
      revealComment.set(index, callback);
    }
    return callback;
  };
  const media = entry ? entryMediaItems(entry) : [];
  const initial = Math.max(
    0,
    Math.min(Number(mediaIndex) || 0, media.length - 1),
  );
  useEffect(() => {
    setActive(initial);
    track.current?.scrollTo({ x: initial * width, animated: false });
  }, [initial, width, entry?.id]);
  const show = (index: number) => {
    const next = Math.max(0, Math.min(index, media.length - 1));
    setActive(next);
    track.current?.scrollTo({ x: next * width, animated: !reduced });
  };
  const content = (
    <DocumentEntryContext.Provider value={entry?.id}><ViewportShell suppressAudioPlayer surface={tokens.raisedSurface}>
      <View style={[layout.content, layout.appBar]}>
        <Button
          size="icon"
          emphasis="bare"
          accessibilityLabel="Close media viewer"
          onPress={close}
        >
          <Icon name="x" size={24} />
        </Button>

      </View>
      {loading ? (
        <ActivityIndicator accessibilityLabel="Loading media" />
      ) : !entry ? (
        <View style={[layout.content, layout.section]}>
          <Text accessibilityRole="alert" style={layout.text}>
            This entry is unavailable.
          </Text>
          <Button
            onPress={() => {
              retry?.();
            }}
          >
            Try again
          </Button>
        </View>
      ) : !media.length ? (
        <Text style={[layout.content, layout.muted]}>
          This entry has no media.
        </Text>
      ) : (
        <>
          <ScrollView
            ref={track}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={layout.grow}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            onScroll={(event) => {
              if (width)
                setActive(
                  Math.max(
                    0,
                    Math.min(
                      media.length - 1,
                      Math.round(event.nativeEvent.contentOffset.x / width),
                    ),
                  ),
                );
            }}
            scrollEventThrottle={32}
            accessibilityLabel="Media viewer"
          >
            {media.map(({ node, link }, index) => {
              const ratio =
                Number(node.attrs?.width) > 0 && Number(node.attrs?.height) > 0
                  ? Number(node.attrs?.width) / Number(node.attrs?.height)
                  : 1;
              const imageWidth = Math.min(
                width - 32,
                720,
                viewport.height * 0.65 * ratio,
              );
              return (
                <ScrollView key={index} ref={view => { if (view) slides.current.set(index, view); else slides.current.delete(index); }} aria-hidden={active !== index} accessibilityElementsHidden={active !== index} importantForAccessibility={active === index ? "auto" : "no-hide-descendants"} tabIndex={active === index ? 0 : -1} style={{ width }} contentContainerStyle={[styles.slide, audioDiscussion && styles.discussionSlide, { minHeight: viewport.height - 180 }]} showsVerticalScrollIndicator={false}>
                  <View
                    style={[
                      styles.media,
                      node.type === "image"
                        ? { width: imageWidth }
                        : { width: Math.min(width - 32, 720) },
                    ]}
                  >
                    {link ? <EntryLinkPreviewDetail item={link} interactive={active === index} /> : node.type === "image" ? (
                      <AppImage
                        interactive={active === index}
                        src={String(node.attrs?.src || "")}
                        alt={String(node.attrs?.alt || "Entry image")}
                        width={Number(node.attrs?.width) || undefined}
                        height={Number(node.attrs?.height) || undefined}
                      />
                    ) : node.type === "audio" && audioDiscussion ? (
                      <AudioTimelineDiscussion key={String(node.attrs?.audioAssetId)} node={node} {...audioDiscussion} onComposeVisible={reveal(index)} onNavigate={close} />
                    ) : node.type === "audio" && entry.id ? (
                      <PersistedAudioDiscussion entryId={entry.id} node={node} onComposeVisible={reveal(index)} onNavigate={close} />
                    ) : (
                      <DocumentMedia node={node} expanded previewOnly={active !== index} />
                    )}
                  </View>
                </ScrollView>
              );
            })}
          </ScrollView>
          {entry.created_at && <Text style={styles.date}>
            {new Date(entry.created_at).toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </Text>}
          <View style={styles.controls}>
            <Button
              emphasis="bare"
              accessibilityLabel="Previous media"
              disabled={active === 0}
              onPress={() => show(active - 1)}
            >
              <Icon name="caretLeft" size={20} />
            </Button>
            {media.map(({ node }, index) => (
              <Button
                key={index}
                emphasis="bare"
                accessibilityLabel={`Show ${node.type} ${index + 1}`}
                selected={active === index}
                style={styles.dotTarget}
                onPress={() => show(index)}
              >
                <View
                  style={[styles.dot, active === index && styles.selected]}
                />
              </Button>
            ))}
            <Button
              emphasis="bare"
              accessibilityLabel="Next media"
              disabled={active >= media.length - 1}
              onPress={() => show(active + 1)}
            >
              <Icon name="caretRight" size={20} />
            </Button>
          </View>
        </>
      )}
    </ViewportShell></DocumentEntryContext.Provider>
  );
  return Platform.OS === "web" ? (
    <Modal visible transparent onRequestClose={close}>{content}</Modal>
  ) : content;
}
const styles = StyleSheet.create({
  slide: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
  },
  discussionSlide: { justifyContent: "flex-start" },
  media: { maxWidth: 720 },
  date: {
    fontFamily: "Lato",
    fontSize: 14,
    color: tokens.muted,
    textAlign: "center",
    padding: 12,
  },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    paddingBottom: 12,
  },
  dotTarget: { width: 44, padding: 0 },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: tokens.muted,
    opacity: 0.35,
  },
  selected: { backgroundColor: tokens.ink, opacity: 1 },
});


/** Adapt one authorized session asset to the same viewer used by entry media. */
export function AudioAssetMediaViewer({ assetId, audioNodeId, entryId, onClose }: {
  entryId?: number; assetId: string; audioNodeId?: string | null; onClose: () => void;
}) {
  return <EntryMediaViewer entry={{ id: entryId, format: "mixed_media", format_data: null,
    content: { type: "doc", content: [{ type: "audio", attrs: {
      audioAssetId: Number(assetId), nodeId: audioNodeId ?? undefined,
    } }] },
  }} onClose={onClose} />;
}
