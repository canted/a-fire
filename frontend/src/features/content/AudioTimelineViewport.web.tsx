import { useEffect, useRef, useState } from "react";
import type { AudioTimelineViewportProps } from "./AudioTimelineViewport.types";
import styles from "./AudioTimelineViewport.module.css";

/** Browser scrolling owns touch/trackpad momentum; mouse dragging uses the same scroll position. */
export function AudioTimelineViewport({ full = false, disabled = false, position, duration, onSeek, onInteract, reducedMotion, control, children }: AudioTimelineViewportProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const scale = width / Math.max(0.001, full ? duration || 10 : Math.min(10, duration || 10));
  const latest = useRef({ position, onSeek, onInteract, scale }); latest.current = { position, onSeek, onInteract, scale };
  const active = useRef(false), frame = useRef(0), settled = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const wheelHandler = useRef<((event: WheelEvent) => void) | undefined>(undefined);
  const syncTarget = useRef<number | undefined>(undefined);
  const drag = useRef<{ x: number; at: number; velocity: number } | undefined>(undefined);
  useEffect(() => {
    const node = viewport.current!;
    const wheel = (event: WheelEvent) => wheelHandler.current?.(event); node.addEventListener("wheel", wheel, { passive: false });
    const observer = new ResizeObserver(() => setWidth(node.clientWidth)); observer.observe(node);
    return () => { node.removeEventListener("wheel", wheel); observer.disconnect(); cancelAnimationFrame(frame.current); clearTimeout(settled.current); };
  }, []);
  useEffect(() => {
    cancelAnimationFrame(frame.current);
    clearTimeout(settled.current);
    drag.current = undefined;
    active.current = false;
  }, [full, disabled]);
  useEffect(() => {
    if (!active.current && viewport.current) {
      syncTarget.current = full ? 0 : position * scale;
      viewport.current.scrollLeft = syncTarget.current;
    }
  }, [position, scale, full]);
  const begin = () => { cancelAnimationFrame(frame.current); clearTimeout(settled.current); active.current = true; syncTarget.current = undefined; latest.current.onInteract(); };
  const end = () => { clearTimeout(settled.current); settled.current = setTimeout(() => { if (!drag.current) active.current = false; }, 180); };
  const release = () => {
    const lastDrag = drag.current;
    // A pointer held still before release is not a throw.
    const age = lastDrag ? performance.now() - lastDrag.at : Infinity;
    const velocity = age < 80 ? (lastDrag?.velocity ?? 0) * Math.exp(-age / 40) : 0;
    drag.current = undefined;
    if (reducedMotion || Math.abs(velocity) < 0.05) { end(); return; }
    let speed = velocity, last = performance.now();
    const coast = (now: number) => {
      const node = viewport.current; if (!node) return;
      const dt = Math.min(32, now - last); last = now;
      const before = node.scrollLeft; node.scrollLeft += speed * dt; speed *= Math.exp(-dt / 240);
      if (Math.abs(speed) > 0.02 && Math.abs(node.scrollLeft - before) > 0.1) frame.current = requestAnimationFrame(coast);
      else end();
    };
    frame.current = requestAnimationFrame(coast);
  };
  wheelHandler.current = event => {
    if (disabled) { event.preventDefault(); return; }
    if (full) return;
    event.preventDefault(); begin();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (viewport.current) viewport.current.scrollLeft += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1);
    end();
  };
  return <div ref={viewport} className={styles.viewport} style={full || disabled ? { touchAction: "none", overflowX: "hidden", cursor: disabled ? "default" : undefined } : undefined} data-audio-timeline-scroll role="group" aria-label="Audio timeline"
    onKeyDown={event => { if (disabled) return; if ((event.target as HTMLElement).getAttribute("role") !== "slider") return; if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) onInteract(); control.onKeyDown({ nativeEvent: { key: event.key }, preventDefault: () => event.preventDefault() }); }}
    onPointerDown={event => {
      if (disabled) return;
      if ((event.target as HTMLElement).closest('button,[role="button"]')) return;
      if (full) {
        const bounds = event.currentTarget.getBoundingClientRect();
        onSeek(Math.max(0, Math.min(duration, (event.clientX - bounds.left) / bounds.width * duration)));
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
      begin();
      if (event.pointerType !== "touch") {
        event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, at: performance.now(), velocity: 0 };
      }
    }}
    onPointerMove={event => {
      if (disabled) return;
      if (full) {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          const bounds = event.currentTarget.getBoundingClientRect();
          onSeek(Math.max(0, Math.min(duration, (event.clientX - bounds.left) / bounds.width * duration)));
        }
        return;
      }
      const previous = drag.current; if (!previous) return;
      const now = performance.now(), dx = previous.x - event.clientX;
      event.currentTarget.scrollLeft += dx;
      drag.current = { x: event.clientX, at: now, velocity: previous.velocity * 0.35 + dx / Math.max(1, now - previous.at) * 0.65 };
    }} onPointerUp={release} onPointerCancel={() => { cancelAnimationFrame(frame.current); drag.current = undefined; end(); }}
    onScroll={event => {
      if (disabled || full || !active.current) return;
      const left = event.currentTarget.scrollLeft;
      if (syncTarget.current !== undefined && Math.abs(left - syncTarget.current) < 1) return;
      const seconds = Math.max(0, Math.min(duration, left / latest.current.scale));
      if (Math.abs(seconds - latest.current.position) > 0.005) latest.current.onSeek(seconds);
      if (active.current) end();
    }}>
    <div role="slider" tabIndex={disabled ? -1 : 0} aria-disabled={disabled} className={styles.seekControl} aria-label={control.accessibilityLabel} aria-valuemin={0} aria-valuemax={duration} aria-valuenow={position} aria-valuetext={control.accessibilityValue.text} />
    <div className={styles.content} style={{ width: duration * scale, paddingInline: full ? 0 : width / 2 }}>{children(duration * scale, width)}</div>
  </div>;
}
