import { ArtistStatement } from "../content/ArtistStatement";
import { entryCardStyles, useEntryCardTreatment, type EntryCardTreatment } from "../home/homeProjectStyles";
import { ObjectName, ObjectIdentity } from "../../components/ObjectIdentity";
import { AutomationMarker } from '../content/AutomationMarker';
import { ProjectSavedReplyPreview } from "./ProjectSavedReplyPreview";
import { ProjectIcon } from "./ProjectIcon";
import { projectTimelineGroups, projectTimelineRows, projectSharedRooms } from "../../lib/projectTimeline";
import { useProjectTimeline, useProjectCopies } from "../../hooks/useProjectTimeline";
import { PageScrollView } from "../../components/PageScrollView";
import { useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { RoomIdentityChip } from "../rooms/RoomIdentityChip";
import { AppImage } from "../../components/AppImage";
import { PopupMenu } from "../../components/PopupMenu";
import { ViewportShell } from "../../components/ViewportShell";
import { ViewportToolbar } from "../../components/ViewportToolbar";
import { EntryContent } from "../content/EntryContent";
import { AuthorStripe } from "../rooms/MessageGroup";
import { useProject, useProjectInvitation } from "../../hooks/useProjects";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { useContentLink } from "../../hooks/useContentLink";
import type { ProjectEntry } from "../../lib/api/projectEntries";
import { materialPresentation } from "../../lib/materialDocument";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";
import { ProjectOnboarding } from "./ProjectOnboarding";

const replyTimelineLayout = { inset: 22, starWidth: 32, gap: 8 };

export function ProjectScreen() {
  const { projectId, entryId } = useLocalSearchParams<{ projectId: string; entryId?: string }>();
  const query = useProject(projectId);
  const allowed = Boolean(query.data && !query.error && !query.data.invitation_only && query.data.viewer_participation !== "pending");
  const timeline = useProjectTimeline(projectId, allowed, entryId);
  const ready = Boolean(!entryId && allowed && !query.isLoading && timeline.query.data && !timeline.query.error && !timeline.query.isLoading);
  return <ProjectOnboarding key={projectId} ready={ready} tour><ProjectView query={query} timeline={timeline} /></ProjectOnboarding>;
}

function ProjectView({ query, timeline }: { query: ReturnType<typeof useProject>; timeline: ReturnType<typeof useProjectTimeline> }) {
  const { projectId, entryId } = useLocalSearchParams<{
    projectId: string;
    entryId?: string;
  }>();
  const invitation = useProjectInvitation(projectId);
  const navigation = useRoomNavigation();
  const router = useRouter();
  const links = useContentLink();
  const [error, setError] = useState<string>();
  const [options, setOptions] = useState(false);
  const shareEntry = (entry: ProjectEntry) => navigation.destination(`/app/projects/${projectId}/entries/${entry.id}/share`);
  const anchor = useRef<View>(null);
  const project = query.data;
  const copies = useProjectCopies(projectId, entryId, Boolean(entryId && project && !query.error && !project.invitation_only && project.viewer_participation !== "pending"));
  const answer = async (response: "accept" | "decline") => {
    setError(undefined);
    try {
      await invitation.trigger(response);
      if (response === "decline") router.replace("/app/projects");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not update your invitation.",
      );
    }
  };
  const invitationOnly =
    project?.invitation_only || project?.viewer_participation === "pending";
  const entries = timeline.entries;
  const groups = entryId
    ? projectTimelineGroups(entries).map(group => ({ ...group, row: undefined }))
    : projectTimelineRows(entries).map(row => ({ entry: row.entry, savedReplies: [], row }));
  const detailEntry = entryId ? entries.find(entry => String(entry.id) === entryId) : undefined;
  const savedReplyDetail = detailEntry?.kind === "feedback";
  const appBarEntry = savedReplyDetail ? undefined : detailEntry;
  return (
    <ViewportShell
      surface={appBarEntry ? tokens.raisedSurface : tokens.surface}
    >
      <View style={[layout.content, layout.appBar]}>
        <Button
          style={[layout.appBarBack, appBarEntry && layout.appBarBackOnPaper]}
          hitSlop={4}
          size="icon"
          emphasis="bare"
          accessibilityLabel={entryId ? "Back to project" : "Back to home"}
          onPress={() =>
            navigation.ancestor(
              entryId ? `/app/projects/${projectId}` : "/app",
            )
          }
        >
          <Icon name="caretLeft" size={24} />
        </Button>
          <ObjectIdentity
            icon={project ? iconSize => <ProjectIcon name={project.name} imageUrl={project.icon_url}
              symbol={project.icon_symbol} themeColor={project.icon_color} size={iconSize} /> : undefined}
            size="navigation"
            accessibilityRole="header"
           numberOfLines={1}
            ellipsizeMode="tail"
            style={layout.grow}
          >
            {project?.name || "Project"}
          </ObjectIdentity>
        {appBarEntry && (
          <View style={styles.actions}>
            {(appBarEntry.can_edit || appBarEntry.can_share) && (
              <Button
                ref={anchor}
                emphasis="bare"
                size="icon"
                accessibilityLabel="Entry options"
                onPress={() => setOptions(true)}
              >
                <Icon name="dotsThree" size={24} />
              </Button>
            )}
            {appBarEntry.can_edit && (
              <Button
                emphasis="bare"
                style={styles.footerControl}
                onPress={() =>
                  navigation.destination(
                    `/app/projects/${projectId}/entries/${appBarEntry.id}/edit`,
                  )
                }
              >
                Edit
              </Button>
            )}
          </View>
        )}
        {project && !invitationOnly && (!entryId || savedReplyDetail) && (
          <Button
            ref={anchor}
            emphasis="bare"
            size="icon"
            accessibilityLabel="Project options"
            dataSet={{ roomGuideTarget: "project-people" }}
            onPress={() => setOptions(true)}
          >
            <Icon name="dotsThree" size={24} />
          </Button>
        )}
      </View>
      <PageScrollView contentContainerStyle={[layout.section, styles.pageContent]}>
        {query.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading project" />
        )}
        {query.error ? (
          <View style={layout.section}>
            <Text accessibilityRole="alert" style={layout.text}>
              Couldn’t load this project. It may no longer be available to you.
            </Text>
            <Button
              onPress={() => {
                void query.mutate().catch(() => {});
              }}
            >
              Try again
            </Button>
          </View>
        ) : (
          project && (
            <>
              {invitationOnly ? (
                <View style={styles.panel}>
                  <Text accessibilityRole="header" style={layout.pageTitle}>
                    Join this project
                  </Text>
                  <Text style={layout.text}>
                    Accept {project.owner.username}’s invitation to see the
                    entries and add your own.
                  </Text>
                  <View style={styles.actions}>
                    <Button
                      shape="pill"
                      disabled={invitation.isMutating}
                      onPress={() => {
                        void answer("accept");
                      }}
                    >
                      Accept invitation
                    </Button>
                    <Button
                      shape="pill"
                      emphasis="outline"
                      disabled={invitation.isMutating}
                      onPress={() => {
                        void answer("decline");
                      }}
                    >
                      Decline
                    </Button>
                  </View>
                </View>
              ) : (
                <>
                  {!entryId &&
                    Boolean(entries.length) &&
                    project.banner_url && (
                      <View style={styles.banner}>
                        <AppImage
                          src={project.banner_url}
                          width={project.banner_width ?? undefined}
                          height={project.banner_height ?? undefined}
                          alt=""
                        />
                      </View>
                    )}
                  {timeline.query.isLoading && <ActivityIndicator accessibilityLabel="Loading Entries" />}
                  {timeline.query.error && <View><Text accessibilityRole="alert">Couldn’t load Entries. Access may have changed.</Text><Button onPress={() => { void timeline.query.mutate().catch(() => {}); }}>Try again</Button></View>}
                  {groups.map((group) => {
                    const { entry, savedReplies, row } = group;
                    return <ProjectTimelineEntry
                      key={entry.id}
                      entry={entry}
                      savedReplies={savedReplies}
                      connected={row?.connected}

                      roomCopies={entryId && String(entry.id) === entryId ? copies.query.error ? [] : copies.query.data ? copies.submissions : undefined : undefined}
                      moreCopies={!copies.query.error && (copies.query.data ? copies.hasMore : Boolean(entry.submissions_next_cursor))}
                      onCopies={() => { void copies.query.setSize(copies.query.size + 1).catch(() => {}); }}
                      detail={Boolean(entryId)}
                      whiteSurface={Boolean(appBarEntry)}
                      open={() =>
                        navigation.destination(
                          `/app/projects/${projectId}/entries/${entry.id}`,
                        )
                      }
                      edit={() =>
                        navigation.destination(
                          `/app/projects/${projectId}/entries/${entry.id}/edit`,
                        )
                      }
                      share={() => shareEntry(entry)}
                      openLink={(href) => {
                        void links.open(href);
                      }}
                      projectId={projectId}
                    />;
                  })}
                  {timeline.hasMore && <Button disabled={timeline.query.isValidating} onPress={() => { void timeline.query.setSize(timeline.query.size + 1).catch(() => {}); }}>Load more</Button>}
                  {!timeline.query.isLoading && !timeline.query.error && !entries.length && (
                    <View style={styles.empty}>
                      <Text accessibilityRole="header" style={layout.pageTitle}>
                        {entryId ? "Entry unavailable" : "No Entries"}
                      </Text>
                      <Text style={layout.muted}>
                        {entryId
                          ? "This entry may no longer be available to you."
                          : project.can_add_material
                            ? "To add an entry, tap the plus button."
                            : "Entries will appear here."}
                      </Text>
                    </View>
                  )}
                </>
              )}
            </>
          )
        )}
        {(error || links.error) && (
          <Text accessibilityRole="alert" style={layout.text}>
            {error || links.error}
          </Text>
        )}
      </PageScrollView>
      {!entryId &&
        !query.error &&
        project?.can_add_material &&
        !invitationOnly && (
          <ViewportToolbar presentation="actions" trailingAction={
              <Button
                style={layout.entryFab}
                color={tokens.projectEntryAction}
                shape="pill"
                accessibilityLabel="Add entry"
                onPress={() =>
                  navigation.destination(
                    `/app/projects/${projectId}/entries/new`,
                  )
                }
              >
                <Icon name="plusBold" color={tokens.paper} size={24} />
              </Button>
          } />
        )}
      {entryId && copies.query.error && <Button emphasis="link" onPress={() => { void copies.query.mutate().catch(() => {}); }}>Retry shared Rooms</Button>}
      <PopupMenu
        mode="menu"
        open={options}
        title={appBarEntry ? "Entry options" : "Project options"}
        anchor={anchor}
        onClose={() => setOptions(false)}
        actions={
          appBarEntry
            ? [
                ...(appBarEntry.can_edit
                  ? [
                      {
                        id: "edit",
                        label: "Edit entry",
                        onSelect: () => {
                          setOptions(false);
                          navigation.destination(
                            `/app/projects/${projectId}/entries/${appBarEntry.id}/edit`,
                          );
                        },
                      },
                    ]
                  : []),
                ...(appBarEntry.can_share
                  ? [
                      {
                        id: "share",
                        label: "Share with a room",
                        onSelect: () => {
                          setOptions(false);
                          shareEntry(appBarEntry);
                        },
                      },
                    ]
                  : []),
              ]
            : [
                {
                  id: "members",
                  label: "Project members",
                  onSelect: () => {
                    setOptions(false);
                    navigation.destination(`/app/projects/${projectId}/members`);
                  },
                },
                ...(project?.can_edit
                  ? [{
                      id: "settings",
                      label: "Project settings",
                      onSelect: () => {
                        setOptions(false);
                        navigation.destination(`/app/projects/${projectId}/edit`);
                      },
                    }]
                  : []),
              ]
        }
      />

    </ViewportShell>
  );
}
export function ProjectTimelineEntry({
  entry,
  cardTreatment,
  contentPresentation,
  statement,
  onStatementOpen,
  onMediaOpen,
  connected = false,
  unseen = false,
  nested = false,
  savedReplies = [],
  replyPreview,
  detail,
  whiteSurface = detail,
  open,
  edit,
  share,
  openLink,
  onCopies,
  roomCopies,
  moreCopies = Boolean(entry.submissions_next_cursor),
  projectId,
}: {
  entry: ProjectEntry;
  cardTreatment?: EntryCardTreatment;
  statement?: string | null;
  onStatementOpen?: () => void;
  contentPresentation?: React.ComponentProps<typeof EntryContent>["entry"];
  onMediaOpen?: (index: number) => void;
  connected?: boolean;
  unseen?: boolean;
  nested?: boolean;
  savedReplies?: ProjectEntry[];
  replyPreview?: React.ReactNode;
  detail: boolean;
  whiteSurface?: boolean;
  open: () => void;
  edit: () => void;
  share: () => void;
  openLink: (href: string) => void;
  onCopies?: () => void;
  roomCopies?: ProjectEntry["submissions"];
  moreCopies?: boolean;
  projectId: string;
}) {
  const [options, setOptions] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const anchor = useRef<View>(null);
  const treatment = useEntryCardTreatment(cardTreatment);
  const presentation = materialPresentation(entry);
  const feedback = entry.kind === "feedback";
  const sharedRooms = projectSharedRooms(roomCopies ?? entry.submissions);
  const originalDiscussion = !entry.source_available ? undefined
    : entry.source_chat_message_id && entry.source_room_id
      ? `/app/rooms/${entry.source_room_id}/chat#chat-${entry.source_chat_message_id}`
      : entry.source_shared_entry_id
        ? `/app/entries/${entry.source_shared_entry_id}${entry.source_reply_id ? `#reply-${entry.source_reply_id}` : ""}`
        : undefined;
  const actions = [
    ...(entry.can_edit
      ? [{ id: "edit", label: "Edit entry", onSelect: edit }]
      : []),
    ...(entry.can_share
      ? [{ id: "share", label: "Share with a room", onSelect: share }]
      : []),
  ];
  return (
    <View {...{ dataSet: { roomGuideTarget: "project-piece" } }} style={styles.timelineGroup}>
      {detail && !nested && <View style={styles.entryMetadata}>
        {entry.automated_creation && <AutomationMarker size={13} />}
        <Text style={styles.entryDate}>{new Date(entry.created_at).toLocaleDateString(undefined, {
        weekday: "long", month: "short", day: "numeric",
      })}</Text></View>}
      {statement?.trim() && <>
        <Button emphasis="bare" style={styles.statement} accessibilityLabel="Read artist statement" onPress={onStatementOpen ?? open}>
          <ArtistStatement text={statement} quoteSize={18} previewLines={4} />
        </Button>
        <View pointerEvents="none" style={styles.statementConnector} />
      </>}
      {connected && !detail && <View testID={`timeline-connection-${entry.id}`} pointerEvents="none" style={[styles.connector, nested && styles.shortConnector]} />}
    <View style={feedback ? styles.feedbackRow : undefined}>
      {feedback && <View pointerEvents="none" nativeID={`entry-star-${entry.id}`} style={styles.replyStar}>
        <Icon name="starFill" size={16} color={tokens.gray50} />
      </View>}
    <View
      nativeID={`entry-${entry.id}`}
      style={[styles.entry, (!detail || feedback) && styles.card, feedback && styles.feedbackCard, feedback && whiteSurface && styles.cardOutline, (!detail || feedback) && treatment === "ringer" && entryCardStyles.ringer]}
    >
      {unseen && <View pointerEvents="none" accessibilityRole="image" accessibilityLabel="Unseen entry updates" testID={`unseen-entry-${entry.id}`} style={layout.unseenDot} />}
      {feedback && (!detail || nested) ? <View style={styles.replyPreview}>
        <View style={layout.grow}>{replyPreview ?? <ProjectSavedReplyPreview entry={entry} onOpen={open} />}</View></View> : <View style={feedback ? styles.feedback : undefined}>
        {feedback && (
          <AuthorStripe
            name={entry.source_author_name || entry.author.username}
          />
        )}
        <View style={feedback ? layout.grow : undefined}>
          {feedback && (
            <ObjectName weight="bold" style={styles.author}>
              {entry.source_author_name || entry.author.username}
            </ObjectName>
          )}
          <EntryContent
            entry={{ ...(contentPresentation ?? presentation), id: entry.id }}
            onOpen={!detail ? open : undefined}
            preview={!detail}
            onMediaOpen={onMediaOpen ?? ((index) =>
              openLink(
                `/app/projects/${projectId}/entries/${entry.id}/media/${index}`,
              ))
            }
          />
        </View>
      </View>}
      {Boolean(entry.lyrics) && <>
        <Button emphasis="link" expanded={expanded} onPress={() => setExpanded(value => !value)}>Lyrics</Button>
        {expanded && <Text style={layout.text}>{entry.lyrics}</Text>}
      </>}
      {!detail && !feedback && (
        <View style={styles.footer}>
          <Button emphasis="bare" accessibilityLabel="Open entry" style={styles.footerOpen} onPress={open}>
            <View style={styles.footerSide}>
              <Text numberOfLines={1} style={styles.footerLabel}>
                {new Date(entry.created_at).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
              </Text>
            </View>
            {entry.automated_creation && <Icon name="lightningFill" size={13} color={tokens.gray50} />}
            {entry.automated_creation && <View style={styles.footerSide} />}
          </Button>
          {actions.length > 0 && <View style={styles.actions}>
            <Button {...(entry.can_share ? { dataSet: { roomGuideTarget: "project-share" } } : {})} ref={anchor} emphasis="bare" style={styles.footerControl} accessibilityLabel="Entry options" onPress={() => setOptions(true)}>
              <Icon name="dotsThree" size={24} />
            </Button>
            {entry.can_edit && <Button emphasis="bare" style={styles.footerControl} onPress={edit}>
              <Text style={styles.footerLabel}>Edit</Text>
            </Button>}
          </View>}
        </View>
      )}

      {detail && feedback && !nested && (originalDiscussion
        ? <Button emphasis="link" onPress={() => openLink(originalDiscussion)}>Original discussion</Button>
        : <Text style={layout.muted}>Original discussion unavailable.</Text>)}
      <PopupMenu
        mode="menu"
        open={options}
        title="Entry options"
        anchor={anchor}
        onClose={() => setOptions(false)}
        actions={actions.map((action) => ({
          ...action,
          onSelect: () => {
            setOptions(false);
            action.onSelect();
          },
        }))}
      />
    </View>
    </View>
      {savedReplies.map(reply => <ProjectTimelineEntry
        key={reply.id} cardTreatment={treatment} entry={reply} detail={detail} whiteSurface={whiteSurface} connected={!detail} nested projectId={projectId}
        open={() => openLink(`/app/projects/${projectId}/entries/${reply.id}`)}
        edit={edit} share={share} openLink={openLink} />)}
      {detail && (sharedRooms.length > 0 || moreCopies) && <View style={styles.sharedRooms}>
        <Text style={styles.sharedLabel}>Shared in</Text>
        {sharedRooms.map(room => <RoomIdentityChip key={room.room_id} name={room.room_name} avatarUrl={room.circle_icon_url}
          automated={room.automated_creation} accessibilityLabel={`Open shared entry in ${room.room_name}${room.automated_creation ? ", shared by automation" : ""}`}
          onPress={() => openLink(`/app/entries/${room.id}`)} />)}
        {moreCopies && onCopies && <Button emphasis="link" onPress={onCopies}>More Rooms</Button>}
      </View>}

    </View>
  );
}
const styles = StyleSheet.create({
  pageContent: { paddingTop: 4 },
  cardOutline: { borderWidth: 1, borderColor: tokens.border },
  entryMetadata: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  replyPreview: { flexDirection: "row", alignItems: "center" },
  sharedRooms: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, paddingTop: 4 },
  sharedLabel: { fontFamily: "Lato", fontSize: 12, color: tokens.inkMuted },
  entryDate: { flex: 1, fontFamily: "Lato", fontSize: 12, color: tokens.inkMuted, textAlign: "right", paddingHorizontal: 4 },
  timelineGroup: { gap: 12 },
  statement: { marginRight: 22, alignSelf: "stretch", alignItems: "stretch", padding: 8, borderWidth: 1, borderColor: "rgba(57, 47, 47, 0.22)", borderRadius: 10 },
  statementConnector: { alignSelf: "center", width: 2, height: 12, backgroundColor: tokens.border, marginVertical: -12 },
  shortConnector: { top: -12, height: 12 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 44,
    flexShrink: 0,
  },
  panel: {
    padding: 16,
    gap: 16,
    backgroundColor: tokens.raisedSurface,
    borderRadius: 16,
  },
  entry: { gap: 8, padding: 4 },
  card: { backgroundColor: tokens.raisedSurface, borderRadius: 20 },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  footerOpen: { flex: 1, minWidth: 0, flexDirection: "row", justifyContent: "flex-start", paddingHorizontal: 4, paddingVertical: 0, minHeight: 28 },
  footerControl: { paddingHorizontal: 8, paddingVertical: 0, minHeight: 28 },
  footerLabel: { fontFamily: "LatoBold", fontSize: 12, color: tokens.inkMuted },
  footerSide: { flex: 1, minWidth: 0 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: tokens.border,
  },
  feedbackRow: { marginLeft: replyTimelineLayout.inset, flexDirection: "row", alignItems: "center", gap: replyTimelineLayout.gap },
  replyStar: { width: replyTimelineLayout.starWidth, flexShrink: 0, alignItems: "flex-end" },
  feedbackCard: { flex: 1, minWidth: 0, borderRadius: 20 },
  connector: { position: "absolute", top: -tokens.gap, left: "50%", marginLeft: -1, height: tokens.gap, width: 2, backgroundColor: tokens.muted, opacity: 0.325 },
  feedback: {
    flexDirection: "row",
    gap: 8,
    padding: 0,
    borderRadius: 16,
    backgroundColor: tokens.raisedSurface,
  },
  author: {
    color: tokens.ink,
    fontSize: 19,
    paddingVertical: 4,
  },
  banner: { borderRadius: 16, overflow: "hidden" },
  empty: {
    minHeight: 240,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  dock: { alignItems: "flex-end", paddingTop: 12 },
});
