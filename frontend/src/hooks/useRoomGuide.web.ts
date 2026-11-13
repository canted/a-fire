import { useCallback, useLayoutEffect, useState, type RefObject } from "react";
import type { View } from "react-native";
import { roomGuideSteps } from "../features/auth/roomGuide";

/** Adapts real Room targets to PopupMenu's existing anchor and viewport contract. */
export type GuideStep = { id: string; title: string; body: string };
export function useAnchoredGuide(root: RefObject<HTMLDivElement | null>, steps: readonly GuideStep[]) {
  const [index, setIndex] = useState<number | null>(null);
  const [targets, setTargets] = useState<Array<{ step: GuideStep; element: HTMLElement }>>([]);
  const [anchor, setAnchor] = useState<RefObject<View | null>>({ current: null });
  const dismiss = useCallback(() => setIndex(null), []);
  const start = useCallback(() => {
    const available = steps.flatMap(step => {
      const element = root.current?.querySelector<HTMLElement>(`[data-room-guide-target="${step.id}"]`);
      const copy = step.id === "member" && element?.dataset.roomGuideEmpty
        ? { ...step, body: "This Wall is ready for the group’s work. Each person has a place for recent pieces, selected feedback and a statement about their work." } : step;
      return element && element.getBoundingClientRect().width > 0 ? [{ step: copy as typeof step, element }] : [];
    });
    setTargets(available);
    setIndex(available.length ? 0 : null);
  }, [root, steps]);
  const target = index === null ? undefined : targets[index];
  useLayoutEffect(() => {
    if (!target) return;
    const element = target.element;
    const rect = element.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) element.scrollIntoView({ block: "nearest", behavior: "instant" });
    const update = () => {
      if (!element.isConnected) { dismiss(); return; }
      setAnchor({ current: element as unknown as View });
    };
    update();
    const resize = new ResizeObserver(update);
    resize.observe(element);
    window.addEventListener("scroll", update, true);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", update, true);
    };
  }, [target, dismiss]);
  return { start, dismiss, anchor, step: target?.step, index: index ?? 0, count: targets.length,
    back: () => setIndex(value => value === null ? null : Math.max(0, value - 1)),
    next: () => setIndex(value => value === null || value + 1 >= targets.length ? null : value + 1),
  };
}

export function useRoomGuide(root: RefObject<HTMLDivElement | null>) {
  return useAnchoredGuide(root, roomGuideSteps);
}
