import useSWR from "swr";
import { fetchEntry } from "../lib/api/entries";
import { client } from "../lib/api";
import { useRoomSubscription } from "./useRoomSubscription";

/** Shared authorized entry snapshot; reply subscriptions remain in useEntryReplies. */
export function useEntryQuery(id: string | undefined) {
  const entry = useSWR(id ? ["post", id] : null, () => fetchEntry(client, id!));
  // EntryChannel covers replies; the Room owner covers membership changes,
  // including while this Entry or its media viewer is the only mounted route.
  useRoomSubscription(
    entry.data?.entry.room_id ? String(entry.data.entry.room_id) : "",
    async () => {},
    entry.mutate,
    () => { void entry.mutate(undefined, { revalidate: false }); },
  );
  return entry;
}
