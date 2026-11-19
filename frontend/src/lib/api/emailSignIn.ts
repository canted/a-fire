import {
  sessionIsRestricted,
  type SessionStorage,
  type SessionTransport,
} from "./transport";

/** Requesting a code ends the current demo, but never authenticates the recipient. */
export async function requestEmailSignIn(
  client: Pick<SessionTransport, "post" | "setSession">,
  storage: Pick<SessionStorage, "read">,
  payload: { email: string; invitation?: string },
) {
  const previous = await storage.read();
  await client.post<void>("/v1/auth/request_otp", payload);
  if (sessionIsRestricted(previous)) {
    const current = await storage.read();
    if (
      current?.accessToken === previous?.accessToken &&
      current?.refreshToken === previous?.refreshToken
    )
      await client.setSession(null);
  }
}
