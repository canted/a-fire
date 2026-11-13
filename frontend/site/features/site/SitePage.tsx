import { usePasskeySignIn } from "../../hooks/usePasskeySignIn";
import { assignBrowserLocation } from "../../lib/browserNavigation";
import { FormEvent, useState } from "react";
import { Input } from "../../components/Input";
import { Button } from "../../components/Button";
import { Fire } from "../../animations/Fire";
import { useRequestOtpMutation } from "../../hooks/useOtp";
import { useStoredAuthSession } from "../../hooks/useStoredAuthSession";
import { appRoutes } from "../../../src/lib/appRoutes";
import styles from "./SitePage.module.css";

export function SitePage() {
  const navigate = (href: string) => assignBrowserLocation(href);
  const passkey = usePasskeySignIn();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const requestMutation = useRequestOtpMutation();
  const { isAuthenticated } = useStoredAuthSession();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    try {
      await requestMutation.mutateAsync({ email });
      navigate(`/auth/verify?email=${encodeURIComponent(email)}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to send code right now.";
      setError(message);
    }
  };

  const passkeyAction = (
    <Button
      type="button"
      emphasis="link"
      className={`${styles.button} ${styles.emailLink}`}
      size="md"
      shape="pill"
      disabled={passkey.isPending || requestMutation.isPending}
      onClick={() => {
        setError(null);
        void passkey
          .mutateAsync()
          .then(() => navigate(appRoutes.home()))
          .catch((reason) =>
            setError(
              reason instanceof Error
                ? reason.message
                : "Could not sign in. Please try again.",
            ),
          );
      }}
    >
      {passkey.isPending ? "Signing in…" : "Use a passkey"}
    </Button>
  );

  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.fireFrame}>
          <Fire />
        </div>
        <small className={styles.tagline}>gather round</small>
        <h1 className={styles.brand}>a fire</h1>
      </section>
      <section className={styles.actions}>
        {isAuthenticated ? (
          <div className={styles.authenticatedActions}>
            <Button
              type="button"
              className={`${styles.button} ${styles.primaryButton}`}
              size="md"
              shape="pill"
              onClick={() => navigate(appRoutes.home())}
            >
              Sign in
            </Button>
          </div>
        ) : (
          <form
            aria-label="Sign in to A Fire"
            onSubmit={handleSubmit}
            className={styles.form}
          >
            {error && (
              <p role="alert" className={styles.message}>
                {error}
              </p>
            )}
            <Input
              type="email"
              aria-label="Email address"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className={styles.input}
            />
            <div className={styles.submitRow}>
              <Button
                type="submit"
                disabled={requestMutation.isPending || passkey.isPending}
                className={`${styles.button} ${styles.primaryButton}`}
                size="md"
                shape="pill"
              >
                {requestMutation.isPending ? "Sending…" : "Sign in"}
              </Button>
            </div>
            {passkeyAction}
          </form>
        )}
      </section>
    </div>
  );
}
