import { entryMediaItems } from "../../lib/entryMediaItems";
import { plainTextFromTiptap } from "../../lib/tiptap";
import { useSavedReplyAudio } from "../../hooks/useSavedReplyAudio";
import type { ProjectEntry } from "../../lib/api/projectEntries";
import { SavedReplyInlinePreview } from "./SavedReplyInlinePreview";

export function ProjectSavedReplyPreview({ entry, onOpen }: { entry: ProjectEntry; onOpen: () => void }) {
  const audioNode = entryMediaItems(entry).find(item => item.node.type === "audio")?.node;
  const audio = useSavedReplyAudio(audioNode);
  return <SavedReplyInlinePreview avatarUrl={entry.source_author_avatar_url} author={entry.source_author_name || entry.author.username} text={plainTextFromTiptap(entry.content) || (audio ? "" : "Shared media feedback")} audio={audio} onOpen={onOpen} />;
}
