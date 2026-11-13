import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import { client } from "../lib/api";
import {
  addPasskey,
  passkeysSupported,
  signInWithPasskey,
} from "../lib/passkeys";
import { useSession } from "./useSession";
export type PasskeySummary = {
  id: string;
  name: string;
  created_at: string;
  last_used_at: string | null;
};
export function usePasskeySignIn() {
  return useSWRMutation("passkey-sign-in", () => signInWithPasskey(client));
}
export function usePasskeys() {
  const { signedIn } = useSession();
  const query = useSWR(signedIn ? "passkeys" : null, () =>
    client.get<{ passkeys: PasskeySummary[] }>("/v1/auth/passkeys"),
  );
  const update = useSWRMutation(
    "passkey-update",
    async (
      _,
      {
        arg,
      }: {
        arg: { kind: "add"; name: string } | { kind: "remove"; id: string };
      },
    ) => {
      if (arg.kind === "add") await addPasskey(client, arg.name);
      else
        await client.delete(`/v1/auth/passkeys/${encodeURIComponent(arg.id)}`);
      await query.mutate();
    },
  );
  return { query, update, supported: passkeysSupported() };
}
