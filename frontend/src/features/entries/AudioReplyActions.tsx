import type { TiptapDoc } from "../../lib/tiptap";
import { entryContentAfterRichBodyEdit } from "../../lib/materialNodes";
import { useEffect, useRef, useState } from "react";
import { Text, View, type TextInput } from "react-native";
import { Button } from "../../components/Button";
import { Input } from "../../components/Input";
import { PopupMenu } from "../../components/PopupMenu";
import { Icon } from "../../components/Icon";
import { useAudioReplyManagement } from "../../hooks/useAudioComments";
import { audioCommentAnchor, audioCommentText } from "../../lib/audioComments";
import type { Reply } from "../../lib/api/entries";
import { layout } from "../../styles/layout";
export function AudioReplyActions({ reply, entryId }: { reply: Reply; entryId: string }) {
  const anchor = useRef<View>(null);
  const [menu, setMenu] = useState(false), [editing, setEditing] = useState(false), [body, setBody] = useState("");
  const [revision, setRevision] = useState<number>();
  const input = useRef<TextInput>(null);
  useEffect(() => {
    if (!editing) return;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [editing]);
  const mutation = useAudioReplyManagement(entryId);
  const audio = audioCommentAnchor(reply.content);
  if (!reply.can_edit || !audio) return null;
  return <>
    <Button ref={anchor} emphasis="bare" size="icon" accessibilityLabel="Manage audio comment" onPress={() => setMenu(true)}><Icon name="dotsThree" size={18} /></Button>
    <PopupMenu mode="menu" anchor={anchor} open={menu} title="Audio comment" onClose={() => setMenu(false)} actions={[
      { id: "edit", label: "Edit comment", onSelect: () => { setBody(audioCommentText(reply.content)); setRevision(reply.revision); setMenu(false); setEditing(true); } },
      { id: "delete", label: "Delete comment", disabled: mutation.isMutating, onSelect: () => { void mutation.trigger({ id: reply.id, revision: reply.revision, content: reply.content, deleted: true }).then(() => setMenu(false)).catch(() => {}); } },
    ]} />
    <PopupMenu mode="dialog" open={editing} title="Edit comment" onClose={() => setEditing(false)} dismissDisabled={mutation.isMutating} actions={[]}>
      <Input ref={input} accessibilityLabel="Edit audio comment" autoFocus multiline value={body} onChangeText={setBody} editable={!mutation.isMutating} />
      <Button disabled={mutation.isMutating || !body.trim()} onPress={() => {
        const content: TiptapDoc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "audioTimestamp", attrs: { audioAssetId: String(audio.assetId), seconds: audio.seconds, title: audio.title, sourcePath: `/app/entries/${entryId}` } }, { type: "text", text: ` ${body.trim()}` }] }] };
        void mutation.trigger({ id: reply.id, revision, content: entryContentAfterRichBodyEdit(reply.content ?? { type: "doc", content: [] }, content) }).then(() => setEditing(false)).catch(() => {});
      }}>{mutation.isMutating ? "Saving…" : "Save comment"}</Button>
      {mutation.error && <Text accessibilityRole="alert" style={layout.text}>Could not save this change. Reload if this comment changed elsewhere.</Text>}
    </PopupMenu>
    {mutation.error && !editing && <Text accessibilityRole="alert" style={layout.muted}>Could not delete this comment. Try again.</Text>}
  </>;
}
