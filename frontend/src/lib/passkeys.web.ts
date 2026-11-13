import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialRequestOptionsJSON,
  type PublicKeyCredentialCreationOptionsJSON,
} from "@simplewebauthn/browser";
import type { SessionTransport, Tokens } from "./api/transport";

export const passkeysSupported = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  browserSupportsWebAuthn();
export function passkeyError(
  error: unknown,
  operation: "sign-in" | "registration" = "sign-in",
): Error {
  const name =
    error && typeof error === "object" && "name" in error
      ? error.name
      : undefined;
  if (name === "NotAllowedError" || name === "AbortError")
    return new Error(
      operation === "registration"
        ? "No passkey was added. Try again or choose a different device or passkey provider."
        : "Sign-in with a passkey failed. Try again, choose a passkey from another device, or sign in with email instead.",
    );
  if (name === "InvalidStateError")
    return new Error(
      "This passkey is already added. Choose a different device or passkey provider.",
    );
  return error instanceof Error
    ? error
    : new Error("Could not use your passkey. Please try again.");
}
export async function signInWithPasskey(client: SessionTransport) {
  if (!passkeysSupported())
    throw new Error(
      "Passkeys are not available in this browser. Sign in with email instead.",
    );
  try {
    const { options, challengeId } = await client.post<{
      options: PublicKeyCredentialRequestOptionsJSON;
      challengeId: string;
    }>("/v1/auth/passkeys/authentication/options");
    const response = await startAuthentication({ optionsJSON: options });
    const tokens = await client.post<Tokens>(
      "/v1/auth/passkeys/authentication/verify",
      { challengeId, response },
    );
    if (!tokens.accessToken || !tokens.refreshToken)
      throw new Error("Sign-in failed. Please try again.");
    await client.setSession(tokens);
  } catch (error) {
    throw passkeyError(error);
  }
}
export async function addPasskey(client: SessionTransport, name: string) {
  if (!passkeysSupported())
    throw new Error(
      "Passkeys are not available in this browser. Open A Fire in a supported browser to add one.",
    );
  try {
    const { options, challengeId } = await client.post<{
      options: PublicKeyCredentialCreationOptionsJSON;
      challengeId: string;
    }>("/v1/auth/passkeys/registration/options");
    const response = await startRegistration({ optionsJSON: options });
    await client.post<void>("/v1/auth/passkeys/registration/verify", {
      challengeId,
      response,
      name,
    });
  } catch (error) {
    throw passkeyError(error, "registration");
  }
}
