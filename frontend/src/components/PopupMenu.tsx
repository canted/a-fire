import { usePanelPresence } from "../hooks/usePanelPresence";
import { drawerStyles } from "./drawerStyles";
import { useViewportGeometry } from "../hooks/useViewportGeometry";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { usePageSurface } from "../hooks/usePageSurface";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { tokens } from "../styles/tokens";
import { PopupSurface } from "./PopupSurface";

type Action = {
  content?: ReactNode;
  id: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  selected?: boolean;
};
type PopupMenuProps = {
  dismissDisabled?: boolean;
  open: boolean;
  title: string;
  actions: Action[];
  onClose: () => void;
  width?: number;
} & (
  | {
      mode: "guide";
      anchor: RefObject<View | null>;
      children: ReactNode;
      footer?: ReactNode;
    }
  | {
      mode: "menu";
      anchor: RefObject<View | null>;
      children?: never;
      footer?: never;
    }
  | {
      mode: "dialog" | "page" | "drawer" | "welcome";
      anchor?: RefObject<View | null>;
      children?: ReactNode;
      footer?: ReactNode;
    }
);
/** One menu owner for migrated contextual actions and selection controls. */
export function PopupMenu({
  open,
  title,
  actions,
  onClose,
  dismissDisabled = false,
  mode,
  anchor,
  children,
  footer,
  width: panelWidth = 240,
}: PopupMenuProps) {
  const page = mode === "page";
  const drawer = mode === "drawer";
  const guide = mode === "guide";
  const welcome = mode === "welcome";
  const reducedMotion = useReducedMotion();
  usePageSurface(tokens.surface, tokens.ink, open && page);
  const { width } = useWindowDimensions();
  const { height, offsetTop } = useViewportGeometry();
  const anchored = Platform.OS === "web" && (mode === "menu" || guide);
  const [panelHeight, setPanelHeight] = useState(0);
  const [position, setPosition] = useState<{ left: number; top: number; above: boolean; arrow: number }>();
  const panel = useRef<View>(null);
  const items = useRef<Array<View | null>>([]);
  const drawerMotion = usePanelPresence(drawer && open, panelHeight);
  const backdrop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!drawer) return;
    const animation = Animated.timing(backdrop, {
      toValue: open ? 1 : 0,
      duration: reducedMotion ? 0 : open ? 120 : 200,
      useNativeDriver: Platform.OS !== "web",
    });
    animation.start();
    return () => animation.stop();
  }, [open, drawer, reducedMotion, backdrop]);
  const firstEnabled = actions.findIndex((action) => !action.disabled);
  const returnFocus = useRef(anchor?.current);
  returnFocus.current = anchor?.current;
  useLayoutEffect(() => {
    if (!open || !anchored) {
      setPosition(undefined);
      return;
    }
    let active = true;
    const trigger = anchor?.current;
    if (panelHeight)
      trigger?.measureInWindow((x, y, w, h) => {
        if (!active) return;
        const localY = y - offsetTop;
        const above = localY + h + 12 + panelHeight > height - 12;
        const gap = guide ? 12 : 4;
        const top =
          localY + h + gap + panelHeight <= height - 12
            ? localY + h + gap
            : localY - panelHeight - gap;
        const left = Math.max(
            12,
            Math.min(guide ? x + w / 2 - panelWidth / 2 : x + w - panelWidth, width - panelWidth - 12),
          );
        setPosition({
          left,
          top: Math.max(12, Math.min(top, height - panelHeight - 12)),
          above, arrow: Math.max(20, Math.min(x + w / 2 - left - 8, panelWidth - 36)),
        });
      });
    return () => {
      active = false;
    };
  }, [
    open,
    anchored,
    anchor,
    width,
    height,
    offsetTop,
    panelHeight,
    panelWidth,
    guide,
  ]);
  useEffect(() => {
    if (!open) return;
    return () => {
      if (Platform.OS === "web") returnFocus.current?.focus();
    };
  }, [open]);
  useEffect(() => {
    if (open && (!anchored || position))
      (items.current[firstEnabled] ?? panel.current)?.focus();
  }, [open, anchored, position, firstEnabled]);
  return (
    <PopupSurface
      nonmodal={guide || welcome}
      visible={open || (drawer && drawerMotion.present)}
      animationType="none"
      transparent={!page}
      onRequestClose={() => {
        if (!dismissDisabled) onClose();
      }}
      onShow={() => {
        if (Platform.OS === "web")
          (items.current[firstEnabled] ?? panel.current)?.focus();
      }}
    >
      <SafeAreaView
        pointerEvents={guide || welcome ? "box-none" : "auto"}
        {...(Platform.OS === "web" ? {
          onKeyDown: (event: { key: string; stopPropagation: () => void }) => {
            // Native Modal owns Escape on keyup. Keep its earlier keydown
            // from also dismissing the workspace behind this portal.
            if (event.key === "Escape") event.stopPropagation();
          },
        } : {})}
        style={[
          styles.safeArea,
          Platform.OS === "web" && {
            flexGrow: 0,
            flexShrink: 0,
            flexBasis: "auto",
            height,
            transform: [{ translateY: offsetTop }],
          },
        ]}
        edges={page ? ["top", "bottom", "left", "right"] : []}
      >
        <View
          pointerEvents={guide || welcome ? "box-none" : "auto"}
          style={[
            styles.overlay,
            welcome && styles.welcomeOverlay,
            anchored && styles.menuOverlay,
            page && styles.pageOverlay,
            mode === "drawer" && styles.drawerOverlay,
          ]}
        >
          {drawer && (
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.backdrop,
                { opacity: backdrop },
              ]}
            />
          )}
          {!guide && !welcome && <Button
            emphasis="bare"
            accessibilityLabel={`Dismiss ${title}`}
            disabled={dismissDisabled}
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Button>}
          <Animated.View
            ref={panel}
            onLayout={(event) =>
              setPanelHeight(event.nativeEvent.layout.height)
            }
            pointerEvents={anchored && !position ? "none" : "auto"}
            {...(Platform.OS === "web"
              ? {
                  tabIndex: -1,
                  role: anchored && !guide ? "menu" : "dialog",
                  "aria-label": title,
                  "aria-modal": !guide && !welcome,
                }
              : {})}
            accessibilityViewIsModal={!guide && !welcome}
            style={[
              styles.panel,
              (guide || welcome) && styles.guidePanel,
              welcome && Platform.OS === "web" && { outlineStyle: "solid", outlineWidth: 0 },
              { width: panelWidth },
              anchored
                ? {
                    position: "absolute",
                    left: position?.left ?? 12,
                    top: position?.top ?? 12,
                    opacity: position ? 1 : 0,
                  }
                : undefined,
              page && styles.pagePanel,
              drawer && styles.drawerPanel,
              drawer && drawerStyles.panel,
              drawer && drawerMotion.style,
            ]}
          >
            {guide && position && <View pointerEvents="none" style={[styles.guideArrow, {
              left: position.arrow,
              ...(position.above ? { bottom: -8, borderTopColor: tokens.bright, borderTopWidth: 8 }
                : { top: -8, borderBottomColor: tokens.bright, borderBottomWidth: 8 }),
            }]} />}
            {(!anchored || guide) && (
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={[styles.title, (guide || welcome) && styles.guideTitle]}>
                  {title}
                </Text>
                {!guide && !welcome && <Button
                  emphasis="bare"
                  accessibilityLabel={`Close ${title}`}
                  disabled={dismissDisabled}
                  onPress={onClose}
                >
                  <Icon name="x" size={18} />
                </Button>}
              </View>
            )}
            <ScrollView keyboardShouldPersistTaps="handled">
              {children}
              {actions.map((action, index) => (
                <Button
                  ref={(view) => {
                    items.current[index] = view;
                  }}
                  onKeyDown={(event) => {
                    const key = event.nativeEvent.key;
                    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key))
                      return;
                    event.preventDefault();
                    const enabled = actions
                      .map((action, i) => (action.disabled ? -1 : i))
                      .filter((i) => i >= 0);
                    const current = enabled.indexOf(index);
                    const next =
                      key === "Home"
                        ? enabled[0]
                        : key === "End"
                          ? enabled.at(-1)
                          : enabled[
                              (current +
                                (key === "ArrowDown" ? 1 : -1) +
                                enabled.length) %
                                enabled.length
                            ];
                    if (next !== undefined) items.current[next]?.focus();
                  }}
                  key={action.id}
                  accessibilityRole={anchored ? "menuitem" : undefined}
                  emphasis="bare"
                  style={[styles.action, anchored && styles.menuAction]}
                  accessibilityLabel={action.label}
                  selected={action.selected}
                  disabled={action.disabled}
                  onPress={action.onSelect}
                >
                  {action.content ?? <Text style={[styles.label, anchored && styles.menuLabel]}>
                    {action.label}
                  </Text>}
                  {action.selected && <Icon name="checkBold" size={16} />}
                </Button>
              ))}
            </ScrollView>
            {footer}
          </Animated.View>
        </View>
      </SafeAreaView>
    </PopupSurface>
  );
}
const styles = StyleSheet.create({
  welcomeOverlay: { justifyContent: "flex-end", paddingBottom: 88, backgroundColor: "transparent" },
  guidePanel: { backgroundColor: tokens.bright, borderWidth: 0, borderRadius: 16, padding: 12 },
  guideTitle: { color: tokens.artworkInk, fontFamily: "GrenzeBold", fontWeight: "700", fontSize: 30, lineHeight: 33 },
  guideArrow: { position: "absolute", width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderLeftColor: "transparent", borderRightColor: "transparent" },
  safeArea: { flex: 1 },
  drawerOverlay: {
    justifyContent: "flex-end",
    padding: 0,
    backgroundColor: "transparent",
  },
  backdrop: { backgroundColor: "rgba(26,37,39,0.15)" },
  drawerPanel: {
    width: "100%",
    maxWidth: 760,
  },
  pageOverlay: { backgroundColor: tokens.surface },
  pagePanel: {
    flex: 1,
    width: "100%",
    maxWidth: 760,
    maxHeight: "100%",
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: tokens.surface,
  },
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(26,37,39,0.15)",
    padding: 12,
  },
  menuOverlay: { backgroundColor: "transparent" },
  menuAction: { minHeight: 32, paddingHorizontal: 10, paddingVertical: 6 },
  menuLabel: { fontSize: 14 },
  panel: {
    boxShadow: "0 8px 24px rgba(26,37,39,0.18)",
    width: 240,
    maxHeight: "80%",
    maxWidth: "100%",
    padding: 8,
    backgroundColor: tokens.raisedSurface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: tokens.border,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    flex: 1,
    fontFamily: "LatoBold",
    fontSize: 14,
    color: tokens.ink,
    padding: 12,
  },
  action: {
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 48,
  },
  label: { fontFamily: "Lato", fontSize: 16, color: tokens.ink, flexShrink: 1 },
});
