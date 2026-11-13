import { GuideContents } from "./GuideContents";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ActivityIndicator, Text, View, type TextInput } from "react-native";
import { Button } from "../../components/Button";
import { Fire } from "../../components/Fire";
import { Input } from "../../components/Input";
import { PopupMenu } from "../../components/PopupMenu";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { usePageSurface } from "../../hooks/usePageSurface";
import { useRoomGuide } from "../../hooks/useRoomGuide.web";
import { tokens } from "../../styles/tokens";
import styles from "./InvitationArrival.module.css";

export type InvitationStage = "invitation" | "expanding" | "access" | "filling" | "covered" | "revealing" | "room";
export type WelcomeTreatment = "warm" | "border" | "dimmed";

/** Reviewable browser motion study. Authentication and the authorized Room are supplied by callers. */
export function InvitationArrival({ children, needsAccess = false, roomName, inviter,
  onVerify, onAccept, onReplay, forceReducedMotion = false, welcomeTreatment = "warm",
  initialStage = "invitation", roomReady = true, onCovered, onEntered, showWelcome = true,
  onDismissWelcome, accessContent, invitationContent, disabled = false, guideRef,
  accessComplete = false, welcomeMessage, guideEnabled = true,
  onCancelArrival,
}: {
  children: ReactNode; needsAccess?: boolean; roomName: string; inviter: string;
  onAccept: () => Promise<"access" | "room" | void>; onVerify?: (email: string) => Promise<void>;
  onReplay?: () => void; forceReducedMotion?: boolean;
  welcomeTreatment?: WelcomeTreatment;
  initialStage?: InvitationStage; roomReady?: boolean; onCovered?: () => void; onEntered?: () => void;
  showWelcome?: boolean; onDismissWelcome?: () => void; accessContent?: ReactNode; invitationContent?: ReactNode;
  disabled?: boolean; guideRef?: { current: (() => void) | null };
  accessComplete?: boolean; welcomeMessage?: string; guideEnabled?: boolean;
  onCancelArrival?: () => void;
}) {
  const preference = useReducedMotion();
  const reduced = preference || forceReducedMotion;
  const [stage, setStage] = useState<InvitationStage>(initialStage);
  usePageSurface(stage === "invitation" ? tokens.coolDarker : "#f5b41a", stage === "invitation" ? tokens.bright : tokens.artworkInk, stage !== "room" && stage !== "revealing");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [welcome, setWelcome] = useState(true);
  const [waiting, setWaiting] = useState(false);
  const [geometry, setGeometry] = useState({ access: 8, fill: 24, fillOffset: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const roomRoot = useRef<HTMLDivElement>(null);
  const guide = useRoomGuide(roomRoot);
  const flame = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const emailInput = useRef<TextInput>(null);
  const welcomeAnchor = useRef<View>(null);
  const flight = useRef(false);
  const coveredNotified = useRef(false);
  const coveredCallback = useRef(onCovered);
  coveredCallback.current = onCovered;
  const enteredCallback = useRef(onEntered);
  enteredCallback.current = onEntered;
  useEffect(() => {
    const measure = () => {
      const host = frame.current;
      const logo = flame.current;
      if (!host || !logo) return;
      // All three frames contain yellow throughout this 120 × 120 source window.
      const fillSourceScale = Math.max(host.clientWidth / 120, host.clientHeight / 120);
      setGeometry({
        // This source window fits inside the common yellow body of all three frames.
        access: Math.max(host.clientWidth / (logo.offsetWidth * 0.5), host.clientHeight / (logo.offsetHeight * (230 / 1520))),
        fill: fillSourceScale * 836 / logo.offsetWidth,
        fillOffset: host.clientHeight * 0.1 + (1216 - 1520 * 0.74) * fillSourceScale,
      });
    };
    const observer = new ResizeObserver(measure);
    if (frame.current) observer.observe(frame.current);
    measure();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (stage === "covered") {
      if (!coveredNotified.current) { coveredNotified.current = true; coveredCallback.current?.(); }
      if (!roomReady) return;
    }
    const next = stage === "expanding" ? "access" : stage === "filling" ? "covered" : stage === "covered" ? "revealing" : stage === "revealing" ? "room" : null;
    if (!next) return;
    const timer = window.setTimeout(() => setStage(next), reduced ? 100 : stage === "covered" ? 160 : stage === "revealing" ? 720 : 1000);
    return () => window.clearTimeout(timer);
  }, [stage, reduced, roomReady]);
  useEffect(() => {
    if (stage !== "covered" || roomReady) { setWaiting(false); return; }
    const timer = window.setTimeout(() => setWaiting(true), 1500);
    return () => window.clearTimeout(timer);
  }, [stage, roomReady]);
  useEffect(() => {
    if (accessComplete && stage === "access") setStage("filling");
  }, [accessComplete, stage]);
  useEffect(() => { if (!guideEnabled) guide.dismiss(); }, [guideEnabled, guide.dismiss]);
  useEffect(() => {
    if (stage === "access") emailInput.current?.focus();
    if (stage === "room") {
      enteredCallback.current?.();
    }
  }, [stage]);
  useEffect(() => {
    if (stage === "room" && showWelcome && welcome) heading.current?.focus({ preventScroll: true });
  }, [stage, showWelcome, welcome]);
  const accept = async () => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true); setError("");
    try {
      const result = await onAccept();
      setStage(result === "access" || (result !== "room" && needsAccess) ? "expanding" : "filling");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not open this invitation. Please try again."); }
    finally { flight.current = false; setBusy(false); }
  };
  const verify = async () => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true); setError("");
    try { await onVerify?.(email); setStage("filling"); }
    catch { setError("Could not verify your access. Your details are kept; try again."); }
    finally { flight.current = false; setBusy(false); }
  };
  const inRoom = stage === "room" || stage === "revealing";
  const dismissWelcome = () => { setWelcome(false); guide.dismiss(); onDismissWelcome?.(); };
  const startGuide = () => { setWelcome(false); onDismissWelcome?.(); guide.start(); };
  useEffect(() => {
    if (!guideRef) return;
    guideRef.current = startGuide;
    return () => { guideRef.current = null; };
  });
  const welcomeContent = <>
    {welcomeTreatment !== "dimmed" && <h1 ref={heading} tabIndex={-1}>Welcome to {roomName}.</h1>}
    <p>{welcomeMessage ?? "Everyone has a place on the Wall. Open someone’s work to look closer or reply. Chat is for the conversation in between."}</p>
    <View style={{ flexDirection: "row", gap: 24, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <Button color={welcomeTreatment === "warm" ? tokens.artworkInk : undefined} emphasis="link" onPress={dismissWelcome}>I’ll explore</Button>
      <Button ref={welcomeAnchor} color={welcomeTreatment === "warm" ? tokens.artworkInk : undefined} emphasis="outline" onPress={startGuide}>Show me around</Button>
    </View>
  </>;
  return <div ref={frame} className={styles.frame} data-stage={stage} data-reduced={reduced}
    data-welcome={welcomeTreatment}
    style={{ "--access-scale": geometry.access, "--fill-scale": geometry.fill, "--fill-offset-y": `${geometry.fillOffset}px` } as CSSProperties}>
    <div ref={roomRoot} className={styles.room} inert={!inRoom} aria-hidden={!inRoom}
      onPointerDownCapture={event => {
        if (stage === "room" && welcome && showWelcome && welcomeTreatment !== "dimmed" && !(event.target as Element).closest(`.${styles.welcome}`)) dismissWelcome();
      }}
      onKeyDown={event => { if (event.key === "Escape") dismissWelcome(); }}>
      {children}
      {welcome && showWelcome && stage === "room" && (welcomeTreatment === "dimmed"
        ? <PopupMenu mode="dialog" open title={`Welcome to ${roomName}`} width={360} actions={[]} onClose={dismissWelcome}>
          <div className={styles.modalWelcome}>{welcomeContent}</div>
        </PopupMenu>
        : <div className={styles.welcome}>{welcomeContent}</div>)}
      {guide.step && <PopupMenu key={guide.step.id} mode="guide" anchor={guide.anchor} open title={guide.step.title} width={Math.min(340, (frame.current?.clientWidth ?? 390) - 32)} onClose={guide.dismiss} actions={[]}>
        <GuideContents index={guide.index} count={guide.count} body={guide.step.body} onClose={guide.dismiss} onBack={guide.back} onNext={guide.next} />
      </PopupMenu>}
      {onReplay && <div className={styles.replay}>
        <Button size="sm" emphasis="link" onPress={startGuide}>Room guide</Button>
        <Button size="sm" emphasis="outline" onPress={onReplay}>Replay arrival</Button>
      </div>}
    </div>
    <div className={styles.orange} aria-hidden="true" />
    <div ref={flame} className={styles.flame} aria-hidden="true"><Fire /></div>
    <div className={styles.yellow} aria-hidden="true" />
    {waiting && <div className={styles.waiting} role="status">
      <ActivityIndicator color={tokens.artworkInk} accessibilityLabel="Opening Room" />
      <p>Opening your Room…</p>
      {onCancelArrival && <Button color={tokens.artworkInk} emphasis="link" onPress={onCancelArrival}>Back to Home</Button>}
    </div>}
    {stage === "invitation" && <section className={styles.invitation}>
      <p className={styles.tagline}>gather round</p>
      <h1>a fire</h1>
      <p>{inviter} invited you to <strong>{roomName}</strong>.</p>
      {invitationContent}
      <Button shape="pill" size="md" color={tokens.bright} disabled={busy || disabled} onPress={() => void accept()}>
        <Text style={{ color: tokens.artworkInk, fontFamily: "Lato", fontSize: 16 }}>{busy ? "Opening invitation…" : "Accept invitation"}</Text>
      </Button>
      {error && <p role="alert">{error}</p>}
    </section>}
    {stage === "access" && <section className={accessContent ? styles.accessHost : styles.access}>
      {accessContent ?? <>
      <p>{roomName}</p>
      <h1>You’re almost here.</h1>
      <p>Verify your email to join the Room.</p>
      <label htmlFor="arrival-email">Email address</label>
      <Input ref={emailInput} nativeID="arrival-email" accessibilityLabel="Email address" value={email} onChangeText={setEmail}
        autoComplete="email" keyboardType="email-address" editable={!busy}
        style={{ color: tokens.artworkInk, backgroundColor: "#fccd61", borderColor: "#9d6519" }}
        onSubmitEditing={() => { if (email.includes("@")) void verify(); }} />
      <Button shape="pill" color={tokens.artworkInk} disabled={busy || !email.includes("@")} onPress={() => void verify()}>
        <Text style={{ color: tokens.bright, fontFamily: "Lato", fontSize: 16 }}>{busy ? "Verifying…" : "Continue to the Room"}</Text>
      </Button>
      <small>Motion preview: this simulates successful email verification. No email is sent.</small>
      {error && <p role="alert">{error}</p>}
      </>}
    </section>}
  </div>;
}
