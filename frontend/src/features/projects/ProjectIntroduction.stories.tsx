import { useRef, useState } from "react";
import { SWRConfig, unstable_serialize } from "swr";
import { unstable_serialize as infiniteKey } from "swr/infinite";
import { StorySearchParamsProvider, StoryRouterProvider } from "../../../.storybook/routerFixture";
import { StoryNavigation } from "../../../.storybook/navigationFixture";
import { ProjectsScreen } from "./ProjectsScreen";
import { CreateProjectScreen } from "./CreateProjectScreen";
import { ProjectScreen } from "./ProjectScreen";
import { ProjectIntroduction } from "./ProjectIntroduction";
import { ProjectGuide } from "./ProjectGuide.web";
import type { ProjectDetail, ProjectEntry } from "../../lib/api/projectEntries";

export default { title: "Expo/Onboarding/Project introduction", component: ProjectIntroduction };
type Surface = "listing" | "new" | "project";
const entry: ProjectEntry = {
  id: 301, kind: "material", author: { id: 1, username: "Alex" },
  created_at: "2026-11-10T12:00:00Z", updated_at: "2026-11-10T12:00:00Z",
  format: "mixed_media", format_data: { title: "Leaving room for the next phrase" },
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "A quieter version of the opening. Leaving a little more space before the final line." }] }] },
  can_edit: true, can_share: true, submissions: [],
};
const project: ProjectDetail = {
  id: 12, name: "The spaces between", owner: { id: 1, username: "Alex" }, participants: [], pending_participants: [], rooms: [],
  updated_at: "2026-11-10T12:00:00Z", can_edit: true, can_add_material: true, viewer_participation: "owner", entries: [entry],
};
function Preview({ initial }: { initial: Surface }) {
  const [cache] = useState(() => new Map());
  const [surface, setSurface] = useState(initial);
  const [open, setOpen] = useState(true);
  const startGuide = useRef<(() => void) | null>(null);
  const navigate = (path: string) => setSurface(path.endsWith("/new") ? "new" : path === "/app/projects" || path === "/app" ? "listing" : "project");
  const listKey = ["projects", null, "page", ""];
  const timelineKey = ["project", "12", "timeline", null, null, "recent"];
  const fallback = {
    [unstable_serialize(listKey)]: { projects: [], nextCursor: null },
    [infiniteKey(() => listKey)]: [{ projects: [], nextCursor: null }],
    [unstable_serialize(["project", "12"])]: project,
    [unstable_serialize(timelineKey)]: { entries: [entry], nextCursor: null },
    [infiniteKey(() => timelineKey)]: [{ entries: [entry], nextCursor: null }],
  };
  for (const [key, data] of Object.entries(fallback)) {
    if (!cache.has(key)) cache.set(key, { data, isLoading: false, isValidating: false });
  }
  return <SWRConfig value={{ provider: () => cache, fallback, isPaused: () => true, revalidateOnMount: false, revalidateOnFocus: false }}>
    <StorySearchParamsProvider params={surface === "project" ? { projectId: "12" } : {}}>
      <StoryRouterProvider router={{ push: navigate, replace: navigate, back: () => setSurface("listing"), canGoBack: () => true, setParams: () => {} }}>
        <StoryNavigation onNavigate={navigate}>
          <ProjectGuide startRef={startGuide}>
            {surface === "listing" ? <ProjectsScreen /> : surface === "new" ? <CreateProjectScreen /> : <ProjectScreen />}
          </ProjectGuide>
          <ProjectIntroduction open={open} onClose={() => setOpen(false)} onTour={surface === "project" ? () => { setOpen(false); startGuide.current?.(); } : undefined} />
        </StoryNavigation>
      </StoryRouterProvider>
    </StorySearchParamsProvider>
  </SWRConfig>;
}
export const EmptyListing = () => <Preview initial="listing" />;
export const NewProject = () => <Preview initial="new" />;
export const ProjectView = () => <Preview initial="project" />;
