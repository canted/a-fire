import { useState } from "react";
import { ScrollView } from "react-native";
import type { ProjectDetail } from "../../lib/api/projectEntries";
import { layout } from "../../styles/layout";
import { ProjectMembers } from "./ProjectMembers";

export default { title: "Expo/Projects/Members" };
const initial: ProjectDetail = {
  id: 42, name: "Evening studies", owner: { id: 1, username: "Rowan" },
  participants: [{ id: 2, username: "Maya" }], pending_participants: [{ id: 3, username: "Jon" }],
  rooms: [], entries: [], updated_at: "2026-11-06T12:00:00Z", can_edit: true,
  can_add_material: true, viewer_participation: "owner",
};
function Fixture({ empty = false, busy = false, error, member = false, narrow = false }: {
  empty?: boolean; busy?: boolean; error?: string; member?: boolean; narrow?: boolean;
}) {
  const [project, setProject] = useState({ ...initial, can_edit: !member,
    participants: empty ? [] : initial.participants, pending_participants: empty ? [] : initial.pending_participants });
  return <ScrollView style={{ maxWidth: narrow ? 320 : 760, width: "100%", alignSelf: "center", height: 844 }}
    contentContainerStyle={[layout.content, layout.section]}>
    <ProjectMembers project={project} busy={busy} error={error}
      invite={async username => { setProject(value => ({ ...value, pending_participants: [...value.pending_participants, { id: 4, username }] })); return true; }}
      remove={async person => { setProject(value => ({ ...value, participants: value.participants.filter(item => item.id !== person.id),
        pending_participants: value.pending_participants.filter(item => item.id !== person.id) })); return true; }} />
  </ScrollView>;
}
export const Owner = () => <Fixture />;
export const FirstInvitation = () => <Fixture empty />;
export const Saving = () => <Fixture busy />;
export const FailedInvitation = () => <Fixture error="User not found. Check the username and try again." />;
export const MemberView = () => <Fixture member />;
export const Narrow = () => <Fixture narrow />;
