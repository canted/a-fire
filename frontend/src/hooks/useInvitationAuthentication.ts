import { useEffect, useRef, useState } from "react";
import { useAuthentication, useSession } from "./useSession";
import { usePasskeySignIn } from "./usePasskeys";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Matches the auth service's minimum interval; the server still enforces its limits.
const RESEND_INTERVAL_MS = 30_000;

/** Signs in through canonical session mutations; invitation acceptance remains the caller's job. */
export function useInvitationAuthentication({ invitation, onAuthenticated }: {
  invitation: string;
  onAuthenticated: () => Promise<void>;
}) {
  const session = useSession();
  const { request, verify } = useAuthentication();
  const passkey = usePasskeySignIn();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const flight = useRef(false);
  const authenticated = useRef(false);
  const currentAcceptance = useRef(onAuthenticated);
  currentAcceptance.current = onAuthenticated;
  useEffect(() => {
    if (!sent || resendAt <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= resendAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [sent, resendAt]);
  const unavailable = !session.ready || Boolean(session.error);
  const isBusy = busy || request.isMutating || verify.isMutating || passkey.isMutating;
  const emailValid = EMAIL_PATTERN.test(email.trim());
  const alreadyAuthenticated = session.signedIn || authenticated.current;
  const canSubmit = !unavailable && !isBusy && (alreadyAuthenticated || (sent ? code.length === 6 : emailValid));
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const run = async (operation: () => Promise<void>) => {
    if (flight.current || unavailable || isBusy) return;
    flight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await operation();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in. Please try again.");
    } finally {
      flight.current = false;
      setBusy(false);
    }
  };
  const requestCode = async () => {
    await request.trigger({ email: email.trim(), invitation });
    setEmail(email.trim());
    setCode("");
    setSent(true);
    const requestedAt = Date.now();
    setNow(requestedAt);
    setResendAt(requestedAt + RESEND_INTERVAL_MS);
  };
  return {
    email, setEmail, code,
    setCode: (value: string) => setCode(value.replace(/\D/g, "").slice(0, 6)),
    sent, busy: isBusy, error: session.error || error, canSubmit,
    authenticated: alreadyAuthenticated,
    resendSeconds,
    canResend: sent && !alreadyAuthenticated && !unavailable && !isBusy && resendSeconds === 0,
    canUsePasskey: !unavailable && !isBusy,
    submit: () => {
      if (!canSubmit) return Promise.resolve();
      return run(async () => {
        if (alreadyAuthenticated) {
          await currentAcceptance.current();
        } else if (sent) {
          await verify.trigger({ email: email.trim(), token: code });
          authenticated.current = true;
          await currentAcceptance.current();
        } else await requestCode();
      });
    },
    resend: () => {
      if (!sent || alreadyAuthenticated || resendSeconds > 0 || !emailValid) return Promise.resolve();
      return run(requestCode);
    },
    startOver: () => {
      if (flight.current || isBusy) return;
      setSent(false);
      setCode("");
      setError(undefined);
    },
    usePasskey: () => run(async () => {
      await passkey.trigger();
      authenticated.current = true;
      await currentAcceptance.current();
    }),
  };
}
