import useSWR from "swr";
import type { AudioComment } from "../src/lib/audioComments";
type Result = { canAdd: boolean; comments: AudioComment[]; room: { id: number; name: string | null } | null };
/** Storybook keeps the real viewer contract without contacting an account. */
export function useAudioComments(entryId?: number, assetId?: number) {
  const query = useSWR<Result>(entryId && assetId ? ["story-audio-comments", entryId, assetId] : null, null, { fallbackData: { canAdd: true, comments: [], room: null } });
  const write = async (arg: { id?: string; body?: string; seconds?: number; deleted?: boolean }) => {
    await query.mutate(current => ({ canAdd: true, room: current?.room ?? null, comments: arg.id
      ? (current?.comments ?? []).flatMap(comment => comment.id === arg.id ? arg.deleted ? [] : [{ ...comment, body: arg.body ?? comment.body, revision: comment.revision + 1 }] : [comment])
      : [...(current?.comments ?? []), { id: `story-${Date.now()}`, assetId: String(assetId), seconds: arg.seconds ?? 0, body: arg.body ?? "", author: "Sam", revision: Date.now(), canEdit: true }],
    }), false);
  };
  return { ...query, write, busy: false };
}
export function useAudioReplyManagement() { return { trigger: async () => {}, isMutating: false, error: undefined }; }
