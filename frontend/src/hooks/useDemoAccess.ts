import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useSWRConfig } from "swr";
import useSWRMutation from "swr/mutation";
import { client } from "../lib/api";
import { sessionSubject, type Tokens } from "../lib/api/transport";
import { takeDemoLinkSecret, clearDemoLinkSecret } from "../lib/demoLink";
import { hasClientBuildReloadBlockers } from "../lib/clientBuildReloadBlockers";
import { hasPendingScopedDrafts } from "../lib/scopedDrafts";
import { useSession } from "./useSession";
export function useDemoAccess() {
  const router = useRouter();
  const secret = useRef<string | null>(null);
  const [available, setAvailable] = useState(false);
  const { cache } = useSWRConfig();
  const session = useSession();
  useEffect(() => {
    if (secret.current === null) {
      const link = takeDemoLinkSecret();
      secret.current = link.secret;
      if (link.needsCleanRoute) router.replace("/auth/demo");
    }
    setAvailable(Boolean(secret.current));
  }, [router]);
  const mutation = useSWRMutation("demo-access", async () => {
    if (hasClientBuildReloadBlockers() || hasPendingScopedDrafts(cache)) throw new Error("Finish saving your work before switching to the demo.");
    const tokens = await client.post<Tokens & { redirect: string }>("/v1/demo/exchange", { secret: secret.current }, { authentication: "public" });
    if (hasClientBuildReloadBlockers() || hasPendingScopedDrafts(cache)) throw new Error("Finish saving your work before switching to the demo.");
    if (!tokens.accessToken || !tokens.refreshToken || !/^\/app\/rooms\/\d+$/.test(tokens.redirect)) throw new Error("Could not open this demo. Try the original link again.");
    router.setParams({ demoNext: tokens.redirect, demoUser: sessionSubject(tokens) ?? "" });
    await client.setSession(tokens);
    secret.current = "";
    clearDemoLinkSecret();
    return tokens.redirect;
  });
  return { available, ready: session.ready, signedIn: session.signedIn, storageError: session.error, open: mutation.trigger, busy: mutation.isMutating, error: mutation.error as Error | undefined };
}
