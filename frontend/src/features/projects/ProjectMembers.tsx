import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import type { ProjectDetail } from "../../lib/api/projectEntries";
import type { ProjectPerson } from "../../lib/api/projects";
import { layout } from "../../styles/layout";

type Props = {
  project: ProjectDetail;
  busy?: boolean;
  error?: string;
  status?: string;
  invite: (username: string) => Promise<boolean>;
  remove: (person: ProjectPerson, pending: boolean) => Promise<boolean>;
};

export function ProjectMembers({ project, busy, error, status, invite, remove }: Props) {
  const [username, setUsername] = useState("");
  const [removing, setRemoving] = useState<number>();
  const submit = async () => {
    if (busy || !username.trim()) return;
    if (await invite(username.trim())) setUsername("");
  };
  return <View style={styles.sections}>
    <View style={styles.group}>
      <Text accessibilityRole="header" style={layout.objectName}>{project.name}</Text>
      <Text style={layout.text}>Members can see this Project’s entries and add their own.</Text>
    </View>
    {project.can_edit && <View style={styles.group}>
      <Text accessibilityRole="header" style={layout.pageTitle}>Invite a member</Text>
      <Text style={layout.text}>Enter their A Fire username. They’ll find the invitation in Projects and can accept or decline.</Text>
      <Input accessibilityLabel="Member username" placeholder="Username" autoCapitalize="none" autoCorrect={false}
        value={username} onChangeText={setUsername} editable={!busy} returnKeyType="send"
        onSubmitEditing={() => { void submit(); }} />
      <Button disabled={busy || !username.trim()} onPress={() => { void submit(); }}>Send invitation</Button>
      {error && <Text accessibilityRole="alert" style={layout.text}>{error}</Text>}
      {status && <Text accessibilityLiveRegion="polite" style={layout.text}>{status}</Text>}
    </View>}
    <View style={styles.group}>
      <Text accessibilityRole="header" style={layout.pageTitle}>Members ({project.participants.length + 1})</Text>
      <View style={styles.row}><Text style={[layout.text, styles.name]}>{project.owner.username}</Text><Text style={layout.muted}>Owner</Text></View>
      {project.participants.map(person => <View key={person.id} style={styles.group}>
        <View style={styles.row}>
          <Text style={[layout.text, styles.name]}>{person.username}</Text>
          {project.can_edit && <Button emphasis="outline" disabled={busy} accessibilityLabel={`Remove ${person.username}`}
            onPress={() => setRemoving(person.id)}>Remove</Button>}
        </View>
        {removing === person.id && <View style={styles.group}>
          <Text style={layout.text}>Remove {person.username} from this Project? They’ll lose access to its entries.</Text>
          <View style={styles.row}>
            <Button disabled={busy} onPress={() => { void remove(person, false).then(ok => { if (ok) setRemoving(undefined); }); }}>Confirm removal</Button>
            <Button emphasis="ghost" disabled={busy} onPress={() => setRemoving(undefined)}>Keep member</Button>
          </View>
        </View>}
      </View>)}
      {!project.participants.length && <Text style={layout.muted}>No other members yet.</Text>}
    </View>
    {project.can_edit && <View style={styles.group}>
      <Text accessibilityRole="header" style={layout.pageTitle}>Pending invitations ({project.pending_participants.length})</Text>
      {!project.pending_participants.length && <Text style={layout.muted}>No pending invitations.</Text>}
      {project.pending_participants.map(person => <View key={person.id} style={styles.row}>
        <Text style={[layout.text, styles.name]}>{person.username}</Text>
        <Button emphasis="outline" disabled={busy} accessibilityLabel={`Cancel invitation for ${person.username}`}
          onPress={() => { void remove(person, true); }}>Cancel invitation</Button>
      </View>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  sections: { gap: 32 },
  group: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
});
