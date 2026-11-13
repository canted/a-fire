import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import { useAuthentication, useSession } from "./useSession";
import { useInvitePreview } from "./useInvitePreview";
import { safeRoomReturn } from "../lib/roomLinks";
import { sessionSubject } from "../lib/api/transport";
import { beginInviteIntent, hasInviteIntent, clearInviteIntent, prepareRoomArrival, getInviteAcceptance } from "../lib/roomOnboarding";
import { roomOnboardingStorage } from "../lib/roomOnboardingStorage";

/** Acceptance is the only source of a destination; authentication alone never opens a Room. */
export function useInvitationOnboarding(token: string) {
  const preview = useInvitePreview(token);
  const session = useSession();
  const { invite, logout } = useAuthentication();
  const router = useRouter();
  const [resume] = useState(() => hasInviteIntent(token));
  const [destination, setDestination] = useState<string>();
  const [error, setError] = useState<string>();
  const pending = useRef<Promise<void> | null>(null);
  const autoAttempted = useRef(false);
  const finish = useCallback((redirect: string, userId?: number) => {
    const next = safeRoomReturn(redirect);
    const room = next.match(/^\/app\/rooms\/([1-9]\d*)$/)?.[1];
    if (room && userId && !roomOnboardingStorage.isDismissed(userId, room)) prepareRoomArrival(userId, room);
    if (room && userId && roomOnboardingStorage.isDismissed(userId, room)) {
      clearInviteIntent(token);
      router.replace(next as "/app");
    } else setDestination(next);
  }, [token, router]);
  const accept = useCallback((): Promise<void> => {
    if (pending.current) return pending.current;
    pending.current = invite.trigger(token).then(result => {
      const subject = result.accessToken && result.refreshToken
        ? sessionSubject({ accessToken: result.accessToken, refreshToken: result.refreshToken }) : null;
      const userId = subject ? Number(subject) : undefined;
      finish(result.redirect, userId);
    }).finally(() => { pending.current = null; });
    return pending.current;
  }, [invite.trigger, token, finish]);
  useEffect(() => {
    if (!session.ready || !session.signedIn || !resume || autoAttempted.current) return;
    autoAttempted.current = true;
    const accepted = getInviteAcceptance(token);
    if (accepted && String(accepted.userId) === session.subject) { finish(accepted.redirect, accepted.userId); return; }
    void accept().catch(reason => setError(reason instanceof Error ? reason.message : "Could not accept this invitation. Try again."));
  }, [session.ready, session.signedIn, session.subject, resume, accept, finish, token]);
  const begin = async (): Promise<"access" | "room"> => {
    if (!session.ready || session.error) throw new Error(session.error || "Wait for your session to finish loading.");
    beginInviteIntent(token);
    if (preview.data?.single_use_link && !session.signedIn) return "access";
    try { await accept(); return "room"; }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not accept this invitation.";
      if (/sign in with the email|sign in to claim|already been used/i.test(message)) {
        setError(message);
        return "access";
      }
      throw reason;
    }
  };
  return { preview, session, resume, destination, error, begin, accept, signOut: () => logout.trigger(),
    navigate: () => {
      if (!destination) return;
      clearInviteIntent(token);
      router.replace(destination as "/app");
    },
  };
}
