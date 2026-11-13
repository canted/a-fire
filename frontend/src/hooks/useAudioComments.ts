import { useEffect } from "react";
import useSWR, { useSWRConfig } from "swr";
import useSWRMutation from "swr/mutation";
import { client } from "../lib/api";
import { cable } from "../lib/cable";
import type { AudioComment } from "../lib/audioComments";
type Response = { canAdd: boolean; comments: AudioComment[]; room: { id: number; name: string | null } | null };
export function useAudioComments(entryId?: number, assetId?: number) {
  const { mutate } = useSWRConfig();
  const path = `/v1/entries/${entryId}/audio-comments`;
  const query = useSWR(entryId && assetId ? ["audio-comments", entryId, assetId] : null,
    () => client.get<Response>(`${path}?audio_asset_id=${assetId}`), { refreshInterval: data => data?.room === null ? 10000 : 0 });
  const roomComments = Boolean(query.data?.room);
  useEffect(() => {
    if (!entryId || !roomComments) return;
    const subscription = cable.getCableConsumer().subscriptions.create({ channel: "EntryChannel", id: String(entryId) }, {
      received: () => { void query.mutate().catch(() => {}); }, connected: () => { void query.mutate().catch(() => {}); },
    });
    return () => subscription.unsubscribe();
  }, [entryId, roomComments, query.mutate]);
  const write = useSWRMutation(["write-audio-comment", entryId], async (_, { arg }: { arg: { id?: string; body?: string; seconds?: number; revision?: number; deleted?: boolean } }) => {
    if (!entryId || !assetId) throw new Error("Entry unavailable");
    const result = arg.id ? await client.patch(`${path}/${arg.id}`, arg) : await client.post(path, { ...arg, assetId });
    await refreshAudioCommentViews(mutate, entryId);
    return result;
  });
  return { ...query, write: write.trigger, busy: write.isMutating };
}

/** Reply-area management also works after the original audio has been removed. */
export function useAudioReplyManagement(entryId: string) {
  const { mutate } = useSWRConfig();
  return useSWRMutation(["manage-audio-reply", entryId], async (_, { arg }: { arg: { id: string | number; revision?: number; content?: unknown; deleted?: boolean } }) => {
    await client.patch(`/v1/entries/${entryId}/replies/${arg.id}`, { reply: { expected_revision: arg.revision,
      ...(arg.content ? { content: arg.content } : {}), status: arg.deleted ? "deleted" : "published" } });
    await refreshAudioCommentViews(mutate, entryId);
  });
}

async function refreshAudioCommentViews(mutate: ReturnType<typeof useSWRConfig>["mutate"], entryId: string | number) {
  await Promise.allSettled([mutate(["post", String(entryId)]), mutate(key => Array.isArray(key) &&
    ((key[0] === "audio-comments" && String(key[1]) === String(entryId)) ||
      (key[0] === "project-share-selection" && String(key[2]) === String(entryId))))]);
}
