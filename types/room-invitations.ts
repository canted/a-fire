/** Recipient-owned discovery; no invitation tokens or recipient emails cross this boundary. */
export type PendingRoomInvitation = {
  id: string;
  kind: "member" | "email";
  roomId: number;
  roomName: string;
  inviterName: string;
  createdAt: string;
};

export type PendingRoomInvitations = { invitations: PendingRoomInvitation[] };
