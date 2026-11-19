import { HomeReplyContent } from "./HomeReplyContent";
import { ObjectIdentity, ObjectName } from "../../components/ObjectIdentity";
import { homeProjectStyles, useHomeListTreatment } from "./homeProjectStyles";
import { PageScrollView } from "../../components/PageScrollView";
import { ProjectIcon } from "../projects/ProjectIcon";
import {
  homeRoomHighlights,
} from "../../lib/homeModel";
import { HomeRoomTile } from "./HomeRoomTile";
import { HomeInvitationTile, type InvitationTreatment, type InvitationPalette, type InvitationIcon } from "./HomeInvitationTile";
import { HomeRoomTiles } from "./HomeRoomTiles";
import { AppImage } from "../../components/AppImage";
import { HomeProjectTiles } from "./HomeProjectTiles";
import { useContentLink } from "../../hooks/useContentLink";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { ViewportShell } from "../../components/ViewportShell";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { RoomIcon } from "../../components/RoomIcon";
import { useHome } from "../../hooks/useHome";
import { useIncomingInvites } from "../../hooks/useIncomingInvites";
import { layout } from "../../styles/layout";
import { tokens } from "../../styles/tokens";
export function HomeScreen({ invitationTreatment = "ember", invitationPalette = "mint", invitationIcon = "envelopeOpen" }: { invitationTreatment?: InvitationTreatment; invitationPalette?: InvitationPalette; invitationIcon?: InvitationIcon } = {}) {
  const home = useHome();
  const incoming = useIncomingInvites();
  const invitations = incoming.query.data?.invitations ?? [];
  const pendingCount = invitations.length;
  const appearance = useHomeListTreatment();
  const { width } = useWindowDimensions();
  const frameWidth = Math.min(width, 760) - 32;
  const tileSize = (frameWidth - 4) / 2;
  const navigation = useRoomNavigation();
  const links = useContentLink();
  const data = home.data;
  const first = data?.recentRooms[0];
  const highlights = data ? homeRoomHighlights(data, { count: pendingCount, activityAt: invitations[0]?.createdAt }) : [];
  const allRoomsCount = (data?.totalRoomUnseenCount ?? 0) + pendingCount;
  const entries = (
    data?.recentEntries ||
    data?.recentProjects
      .filter((item) => item.entry)
      .map((item) => ({ ...item, entry: item.entry! })) ||
    []
  ).slice(0, 4);
  const enter = navigation.enter;
  return (
    <ViewportShell>
      <View {...(Platform.OS === "web" ? { dataSet: { roomNavigationReady: "/app" } } : {})} style={[layout.content, styles.appBar]}>
        <Button
          accessibilityLabel="Your profile"
          emphasis="ghost"
          style={styles.profile}
          onPress={() => navigation.destination("/app/profile")}
        >
          <Icon name="userFill" size={28} />
        </Button>
      </View>
      <PageScrollView contentContainerStyle={[styles.content]}>
        {links.error && (
          <Text accessibilityRole="alert" style={layout.text}>
            {links.error}
          </Text>
        )}
        {home.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading your rooms and projects" />
        )}
        {home.error ? (
          <View style={layout.section}>
            <Text accessibilityRole="alert" style={layout.text}>
              Couldn’t load your home screen.
            </Text>
            <Button
              onPress={() => {
                void home.mutate().catch(() => {});
              }}
            >
              Try again
            </Button>
          </View>
        ) : (
          data && (
            <>
              <View style={styles.headingRow}>
                <Text accessibilityRole="header" style={styles.heading}>
                  Rooms
                </Text>
                {first && (
                  <Button
                    accessibilityLabel="New room"
                    emphasis="ghost"
                    style={styles.add}
                    onPress={() => navigation.destination("/app/rooms/new")}
                  >
                    <Icon name="plusBold" size={14} />
                  </Button>
                )}
              </View>
              <HomeRoomTiles>
                {highlights.map((highlight, index) => {
                  if (highlight.kind === "invitations") {
                    return <HomeInvitationTile key={highlight.key} count={highlight.count} featured={index === 0} treatment={invitationTreatment} palette={invitationPalette} invitationIcon={invitationIcon} onPress={() => navigation.destination("/app/rooms/all?invitations=1")} />;
                  }
                  if (highlight.kind === "feedback") {
                    const feedback = highlight.feedback;
                    return <Button key={highlight.key} emphasis="bare" accessibilityLabel={`Feedback on your entry in ${feedback.roomName}`} style={[styles.taskTile, styles.fillTile, styles.replyTile]} onPress={() => navigation.destination(`/app/entries/${feedback.entryId}#reply-${feedback.replyId}`)}>
                      <HomeReplyContent author={feedback.author?.username || "Room member"} avatarUrl={feedback.author?.avatarUrl} text={feedback.preview} featured={index === 0} />
                    </Button>;
                  }
                  if (highlight.kind === "room") {
                    const room = highlight.room;
                    return <HomeRoomTile key={highlight.key} room={room} featured={index === 0} onPress={() => enter(room.id)} />;
                  }
                  const featured = highlight.task;
                  return (
                  <Button
                    key={featured.key}
                    emphasis="bare"
                    accessibilityLabel={`${featured.canJoin ? "Join round in " : ""}${featured.name}: ${featured.text}`}
                    style={[
                      styles.taskTile,
                      styles.fillTile,
                      index > 0 && styles.smallTaskTile,
                    ]}
                    onPress={() => navigation.destination(featured.href)}
                  >
                    {featured.image && (
                      <View style={StyleSheet.absoluteFill}>
                        <AppImage
                          {...featured.image}
                          tiled
                          interactive={false}
                        />
                      </View>
                    )}
                    <View
                      style={[
                        styles.taskCopy,
                        featured.image && styles.taskImageCopy,
                      ]}
                    >
                      {featured.canJoin && (
                        <Text numberOfLines={index ? 1 : 2} style={index ? styles.smallTaskTitle : styles.heading}>{featured.title}</Text>
                      )}
                      {(!featured.canJoin || index === 0) && <View style={styles.taskLine}>
                        {!featured.canJoin && index === 0 && (
                          <Icon name="flagBannerFill" size={14} />
                        )}
                        <Text numberOfLines={index ? 2 : 6} style={[styles.taskText, index > 0 && styles.smallTaskText, { flex: 1 }]}>
                          {featured.text}
                        </Text>
                      </View>}
                      {featured.canJoin && (
                        <Text style={[styles.taskJoin, index > 0 && styles.smallTaskText]}>Join round</Text>
                      )}
                    </View>
                    {!featured.canJoin && (
                      <RoomIcon
                        name={featured.name}
                        avatarUrl={featured.avatar}
                        style={styles.taskIdentity}
                      />
                    )}
                  </Button>
                );})}
                {!highlights.length && <Button emphasis="ghost" accessibilityLabel="Create a room" style={[styles.roomTile, styles.fillTile]} onPress={() => navigation.destination("/app/rooms/new")}>
                  <Image source={require("./assets/circle-invitation.webp")} style={StyleSheet.absoluteFill} />
                  <ObjectName size="navigation" style={styles.tileTitle}>Create a room</ObjectName>
                </Button>}
              </HomeRoomTiles>
              <View style={appearance.list}>
                  <Button
                    emphasis="ghost"
                    style={appearance.row}
                    onPress={() => navigation.destination("/app/rooms/all")}
                  >
                    <Icon name="listBullets" />
                    <Text style={[layout.text, layout.grow]}>All rooms</Text>
                    {allRoomsCount > 0 && (
                      <Text
                        accessibilityLabel={`${data.totalRoomUnseenCount} unseen Room updates and ${pendingCount} pending invitations`}
                        style={layout.unseenBadge}
                      >
                        {allRoomsCount}
                      </Text>
                    )}
                    <Icon name="caretRight" size={16} />
                  </Button>
                  {data.recentRooms.slice(0, 3).map((room) => (
                    <Button
                      key={room.id}
                      emphasis="ghost"
                      style={appearance.row}
                      onPress={() => enter(room.id)}
                    >
                      <ObjectIdentity icon={iconSize => <RoomIcon name={room.name} avatarUrl={room.avatarUrl}  size={iconSize} />} style={layout.grow}>
                        {room.name}
                      </ObjectIdentity>
                      {room.unseenCount > 0 && (
                        <Text accessibilityLabel={`${room.unseenCount} unseen updates in ${room.name}`} style={layout.unseenBadge}>{room.unseenCount}</Text>
                      )}
                      <Icon name="caretRight" size={16} />
                    </Button>
                  ))}
                </View>
              {!first && pendingCount === 0 && (
                <Text style={styles.hint}>
                  A room is a group of peers to share work in progress and
                  exchange feedback. Invited to one? Open the invitation link to
                  join.
                </Text>
              )}
              <View style={styles.headingRow}>
                <Text accessibilityRole="header" style={styles.heading}>
                  Projects
                </Text>
                <Button
                  emphasis="ghost"
                  accessibilityLabel="New project"
                  style={styles.add}
                  onPress={() => navigation.destination("/app/projects/new")}
                >
                  <Icon name="plusBold" size={14} />
                </Button>
              </View>
              {!!entries.length && (
                <HomeProjectTiles entries={entries} />
              )}
              {data.recentProjects.length ? (
                <View style={appearance.list}>
                  <Button
                    emphasis="ghost"
                    style={appearance.row}
                    onPress={() => navigation.destination("/app/projects")}
                  >
                    <Icon name="listBullets" />
                    <Text style={[layout.text, layout.grow]}>All projects</Text>
                    <Icon name="caretRight" size={16} />
                  </Button>
                  {data.recentProjects.map(({ project }) => (
                    <Button
                      key={project.id}
                      emphasis="ghost"
                      style={appearance.row}
                      onPress={() =>
                        navigation.destination(`/app/projects/${project.id}`)
                      }
                    >
                      <ObjectIdentity icon={iconSize => <ProjectIcon
                        name={project.name}
                        imageUrl={project.icon_url}
                        symbol={project.icon_symbol}
                        themeColor={project.icon_color}
                       size={iconSize} />} style={layout.grow}>
                        {project.name}
                      </ObjectIdentity>
                      <Icon name="caretRight" size={16} />
                    </Button>
                  ))}
                </View>
              ) : (
                <>
                  <View style={styles.frame}>
                    <Button
                      emphasis="ghost"
                      style={styles.invitation}
                      onPress={() => void links.open("/app/projects/new")}
                    >
                      <Image
                        source={require("./assets/project-invitation.webp")}
                        style={[
                          styles.invitationImage,
                          { width: tileSize, height: tileSize },
                        ]}
                      />
                      <View style={styles.invitationCopy}>
                        <Text style={styles.invitationTitle}>
                          Create a project
                        </Text>
                      </View>
                      <View style={styles.invitationPlus}>
                        <Icon name="plusBold" size={20} />
                      </View>
                    </Button>
                  </View>
                </>
              )}
            </>
          )
        )}
      </PageScrollView>
    </ViewportShell>
  );
}
const styles = StyleSheet.create({
  replyTile: { backgroundColor: tokens.raisedSurface, paddingHorizontal: 0, paddingVertical: 0 },
  fillTile: { width: "100%", height: "100%", minHeight: 0, borderRadius: 4 },
  smallTaskTile: { padding: 4 },
  smallTaskText: { fontSize: 12, lineHeight: 16 },
  smallTaskTitle: { fontFamily: "LatoBold", fontSize: 12, lineHeight: 16 },
  taskLine: { flexDirection: "row", alignItems: "flex-start", gap: 3 },
  taskTile: {
    padding: 8,
    backgroundColor: tokens.surface,
    alignItems: "stretch",
    justifyContent: "flex-start",
    overflow: "hidden",
    borderRadius: 4,
  },
  taskCopy: { gap: 6 },
  taskImageCopy: { backgroundColor: tokens.raisedSurface, padding: 4 },
  taskText: {
    fontFamily: "Lato",
    fontSize: 14,
    lineHeight: 20,
    color: tokens.ink,
  },
  taskJoin: { fontFamily: "LatoBold", fontSize: 14 },
  taskIdentity: {
    position: "absolute",
    right: 8,
    bottom: 8,
    width: 16,
    height: 16,
  },
  appBar: {
    height: 44,
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  profile: { width: 44, marginRight: -10.625, padding: 0 },
  profileMenu: { paddingVertical: 12 },
  content: { paddingTop: 14, paddingBottom: 24 },
  headingRow: homeProjectStyles.headingRow,
  heading: homeProjectStyles.heading,
  add: {
    minHeight: 24,
    width: 24,
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: tokens.inkWash,
    borderRadius: 12,
  },
  frame: {
    padding: 4,
    borderRadius: 20,
    backgroundColor: tokens.raisedSurface,
    overflow: "hidden",
  },
  roomTile: {
    flexShrink: 0,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: "flex-end",
    alignItems: "flex-start",
    overflow: "hidden",
  },
  tileTitle: {
    color: tokens.paper,
    fontSize: 20,
    lineHeight: 22,
  },
  invitationPlus: { position: "absolute", bottom: 12, right: 12 },
  invitation: {
    borderRadius: 16,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 0,
    paddingVertical: 0,
    gap: 4,
  },
  invitationImage: { flexShrink: 0, aspectRatio: 1, borderRadius: 4 },
  invitationCopy: { flex: 1, gap: 6.4, padding: 6.4 },
  invitationTitle: { fontFamily: "BarlowCondensedSemibold", fontSize: 21, lineHeight: 25.2 },
  invitationBody: { fontFamily: "Lato", fontSize: 14, lineHeight: 20.3 },
  hint: {
    fontFamily: "Lato",
    fontSize: 14,
    lineHeight: 21,
    color: tokens.muted,
    marginHorizontal: 8,
    marginTop: 12,
    marginBottom: 20,
  },
});
