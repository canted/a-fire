import useSWR from "swr";
import { client } from "../lib/api";
import { fetchInvitePreview } from "../lib/api/authInvite";
export function useInvitePreview(token?: string) {
  return useSWR(token ? ["invite-preview", token] : null, () => fetchInvitePreview(client, token!));
}
