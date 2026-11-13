import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { View } from "react-native";
import { layout } from "../styles/layout";
import { BottomToolbar, type BottomToolbarProps } from "./BottomToolbar";

type Registration = Omit<BottomToolbarProps, "audio" | "audioToast"> & { floating?: boolean };

function createStore() {
  const owners = new Map<symbol, Registration>();
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshot: () => [...owners.values()].at(-1) ?? null,
    remove: (owner: symbol) => {
      owners.delete(owner);
      listeners.forEach((listener) => listener());
    },
    publish: (owner: symbol, content: Registration) => {
      owners.set(owner, content);
      listeners.forEach((listener) => listener());
    },
  };
}
const Context = createContext<ReturnType<typeof createStore> | null>(null);
export function ViewportToolbarProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createStore);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function ViewportToolbarHost({ audio, audioToast, suppressToolbar = false }: { audio?: ReactNode; audioToast?: BottomToolbarProps["audioToast"]; suppressToolbar?: boolean }) {
  const store = useContext(Context)!;
  const registration = useSyncExternalStore(store.subscribe, store.snapshot, () => null);
  const active = suppressToolbar ? null : registration;
  return <View pointerEvents="box-none" nativeID={active || audio ? "viewport-toolbar" : undefined} style={active || audio ? layout.toolbarControls : undefined}>
    <BottomToolbar {...active} audio={audio} audioToast={audioToast}>
      {active?.floating ? <View pointerEvents="box-none" nativeID="floating-viewport-toolbar">{active.children}</View> : active?.children}
    </BottomToolbar>
  </View>;
}
/** Register page controls; the viewport shell retains safe-area and keyboard ownership. */
export function ViewportToolbar({ children, floating = false, ...options }: Registration) {
  const store = useContext(Context);
  const owner = useRef(Symbol("viewport-toolbar"));
  useLayoutEffect(() => {
    store?.publish(owner.current, { children, floating, ...options });
  });
  useLayoutEffect(() => {
    const id = owner.current;
    return () => store?.remove(id);
  }, [store]);
  return store ? null : children;
}
