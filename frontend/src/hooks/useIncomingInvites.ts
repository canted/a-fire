import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import useSWRMutation from "swr/mutation";
import { client } from "../lib/api";
import {
  fetchIncomingInvites,
  respondToInvite,
  type PendingRoomInvitation,
} from "../lib/api/invites";

export function useIncomingInvites() {
  const { mutate } = useSWRConfig();
  const query = useSWR(
    "incoming-room-invitations",
    () => fetchIncomingInvites(client),
    { refreshInterval: 30000 },
  );
  const [error, setError] = useState<string>();
  const response = useSWRMutation(
    "incoming-room-invitations",
    async (
      _,
      {
        arg,
      }: {
        arg: {
          invitation: PendingRoomInvitation;
          action: "accept" | "decline";
        };
      },
    ) => {
      const result = await respondToInvite(client, arg.invitation, arg.action);
      // Remove resolved invitations even if a subsequent refresh fails.
      await query.mutate(
        (current) =>
          current && {
            invitations: current.invitations.filter(
              (item) => item.roomId !== arg.invitation.roomId,
            ),
          },
        { revalidate: false },
      );
      void Promise.allSettled([
        query.mutate(),
        mutate("rooms"),
        mutate(["room", String(result.roomId)]),
        mutate((key) => Array.isArray(key) && key[0] === "home"),
      ]);
      return result;
    },
    { populateCache: false },
  );
  return {
    query,
    error,
    busy: response.isMutating,
    async respond(
      invitation: PendingRoomInvitation,
      action: "accept" | "decline",
    ) {
      if (response.isMutating) return;
      setError(undefined);
      try {
        return await response.trigger({ invitation, action });
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not respond to the invitation. Try again.",
        );
      }
    },
  };
}
