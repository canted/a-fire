/** Shared Room lifecycle history; content activity is deliberately excluded. */
export type RoomHistoryEvent = { id: string; date: string } & (
  | { kind: "room-created" }
  | { kind: "member-joined"; member: string }
  | { kind: "round-started" | "round-ended" | "round-cancelled"; round: string; roundId: string }
  | { kind: "side-room-created" | "side-room-archived" | "side-room-reopened"; room: string }
  | { kind: "access-changed"; access: "open" | "masked" | "closed" }
  | { kind: "room-renamed"; from: string; to: string }
  | { kind: "host-changed"; host: string }
);

export type RoomEventPage = { events: RoomHistoryEvent[]; nextCursor: string | null };
