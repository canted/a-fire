import { HomeNavigationList } from "../home/HomeNavigationList";
import { PageScrollView } from "../../components/PageScrollView";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Icon } from "../../components/Icon";
import { ViewportShell } from "../../components/ViewportShell";
import { ProjectIcon } from "./ProjectIcon";
import { useProjects } from "../../hooks/useProjects";
import { useRoomNavigation } from "../../hooks/useRoomNavigation";
import { layout } from "../../styles/layout";
import { type EntryCardTreatment } from "../home/homeProjectStyles";
import { ProjectOnboarding } from "./ProjectOnboarding";

export function ProjectsScreen() {
  const query = useProjects();
  const navigation = useRoomNavigation();
  return (
    <ProjectOnboarding ready={Boolean(query.data && !query.error && !query.isLoading)}><ViewportShell>
      <View style={[layout.content, layout.appBar]}>
        <Button
          style={layout.appBarBack}
          hitSlop={4}
          size="icon"
          emphasis="bare"
          accessibilityLabel="Back to home"
          onPress={() => navigation.home()}
        >
          <Icon name="caretLeft" size={24} />
        </Button>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          ellipsizeMode="tail"
          style={layout.appBarTitle}
        >
          Your projects
        </Text>
        <Button
          emphasis="bare"
          accessibilityLabel="New project"
          onPress={() => navigation.destination("/app/projects/new")}
        >
          <Icon name="plusBold" size={20} />
        </Button>
      </View>
      <PageScrollView>
        {query.isLoading && (
          <ActivityIndicator accessibilityLabel="Loading projects" />
        )}
        {query.error ? (
          <View style={layout.section}>
            <Text accessibilityRole="alert" style={layout.text}>
              Could not load projects.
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
          query.data && (
            <>
              <ProjectList
                projects={query.data.projects}
                onOpen={(id) => navigation.destination(`/app/projects/${id}`)}
              />
              {!query.data.projects.length && (
                <Text style={layout.muted}>
                  You don’t have any projects yet.
                </Text>
              )}
            </>
          )
        )}
        {query.hasMore && (
          <Button
            disabled={query.isValidating}
            onPress={() => void query.loadMore().catch(() => {})}
          >
            Load more projects
          </Button>
        )}
      </PageScrollView>
    </ViewportShell></ProjectOnboarding>
  );
}

/** Shared with the appearance studies; receives the production list contract. */
export function ProjectList({
  projects,
  onOpen,
  treatment,
}: {
  projects: NonNullable<ReturnType<typeof useProjects>["data"]>["projects"];
  onOpen: (id: string) => void;
  treatment?: EntryCardTreatment;
}) {
  return (
    <HomeNavigationList
      items={projects.map((project) => ({
        id: String(project.id),
        name: project.name,
        status:
          project.viewer_participation === "pending" ? "Invited" : undefined,
        icon: (size) => (
          <ProjectIcon
            name={project.name}
            imageUrl={
              project.viewer_participation === "pending"
                ? undefined
                : project.icon_url
            }
            symbol={project.icon_symbol}
            themeColor={project.icon_color}
            size={size}
          />
        ),
      }))}
      onOpen={onOpen}
      treatment={treatment}
    />
  );
}
