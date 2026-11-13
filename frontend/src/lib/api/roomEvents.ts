import type { RoomEventPage } from "../../../../types/room-events";
import type { SessionTransport } from "./transport";
export type { RoomHistoryEvent, RoomEventPage } from "../../../../types/room-events";

export function fetchRoomEvents(client: Pick<SessionTransport, "get">, room: string, cursor?: string | null) {
  return client.get<RoomEventPage>(`/v1/rooms/${room}/events${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
}
