import { useEffect } from "react";
import { useSWRConfig } from "swr";
import useSWRInfinite, { unstable_serialize } from "swr/infinite";
import { client } from "../lib/api";
import { fetchRoomEvents, type RoomEventPage } from "../lib/api/roomEvents";
import { registrations } from "../lib/infiniteQueryRegistry";

export function useRoomEvents(room: string, access?: "member" | "visitor") {
  const { cache } = useSWRConfig();
  const getKey = (index: number, previous: RoomEventPage | null) => !access || (index > 0 && !previous?.nextCursor)
    ? null : ["room-events", room, access, index ? previous!.nextCursor : null] as const;
  const query = useSWRInfinite(getKey, ([, id, , cursor]) => fetchRoomEvents(client, id, cursor),
    { refreshInterval: 15000, revalidateAll: true });
  useEffect(() => {
    if (!access) return;
    const entry = { queryKey: ["room-events", room, access], cacheKey: unstable_serialize(getKey),
      revalidate: () => query.mutate(), update: (updater: any) => query.mutate(updater) };
    const entries = registrations(cache);
    entries.add(entry);
    return () => { entries.delete(entry); };
  });
  const allowed = Boolean(access && !query.error);
  return {
    events: allowed ? [...new Map((query.data ?? []).flatMap(page => page.events).map(event => [event.id, event])).values()] : [],
    hasMore: Boolean(allowed && query.data?.at(-1)?.nextCursor),
    loading: Boolean(access && (query.isLoading || query.isValidating || (query.size > (query.data?.length ?? 0) && !query.error))),
    error: access ? query.error : undefined,
    loadEarlier: () => query.setSize(size => size + 1),
    retry: () => query.mutate(),
  };
}
