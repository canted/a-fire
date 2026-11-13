import type { SessionTransport } from "./api/transport";
// Native enrollment is deferred; web owns the browser credential APIs.
export const passkeysSupported = () => false;
export async function signInWithPasskey(
  _client: SessionTransport,
): Promise<void> {
  throw new Error(
    "Passkeys are available in the A Fire website. Sign in with email here.",
  );
}
export async function addPasskey(
  _client: SessionTransport,
  _name: string,
): Promise<void> {
  throw new Error("Open A Fire in a supported browser to add a passkey.");
}
