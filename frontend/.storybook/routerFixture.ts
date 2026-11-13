import {
  cloneElement,
  createContext,
  createElement,
  useContext,
  useEffect,
  type ReactNode,
  type ReactElement,
} from "react";
import { Text } from "react-native";
import type { TextStyle, TextProps, StyleProp } from "react-native";
type StoryRouter = {
  push(path: string): void;
  replace(path: string): void;
  back(): void;
  canGoBack(): boolean;
  setParams(params: Record<string, unknown>): void;
};
const Router = createContext<StoryRouter | null>(null);
const SearchParams = createContext<Record<string, string>>({});
export function StorySearchParamsProvider({
  children,
  params,
}: {
  children: ReactNode;
  params: Record<string, string>;
}) {
  return createElement(SearchParams.Provider, { value: params }, children);
}
export function StoryRouterProvider({
  children,
  router,
}: {
  children: ReactNode;
  router: StoryRouter;
}) {
  return createElement(Router.Provider, { value: router }, children);
}
export const Stack = Object.assign(() => null, { Screen: () => null });
// Isolated presentations are always foreground. Real routes are checked separately.
export function useIsFocused() {
  return true;
}

export function useFocusEffect(effect: () => void | (() => void)) {
  useEffect(effect, [effect]);
}

export function useLocalSearchParams() {
  return useContext(SearchParams);
}
const unavailableNavigation = () => {
  throw new Error("This isolated story does not provide route navigation.");
};
function defaultRouter(): StoryRouter {
  return {
    push: (_path: string) => unavailableNavigation(),
    replace: (_path: string) => unavailableNavigation(),
    back: unavailableNavigation,
    canGoBack: () => false,
    setParams: (_params: Record<string, unknown>) => unavailableNavigation(),
  };
}
export function useRouter() {
  return useContext(Router) ?? defaultRouter();
}
export function usePathname() {
  return "/";
}
export const useGlobalSearchParams = useLocalSearchParams;

/** Isolated stories have no navigation stack to remove; browser unload protection still runs. */
export function useNavigation() { return { dispatch: unavailableNavigation }; }
export function usePreventRemove(_prevent: boolean, _callback: (event: { data: { action: unknown } }) => void) {}

// Redirect-only routes are outside isolated screen previews.
export function Redirect() { return null; }

/** Keep real link semantics and hrefs in previews; no app routes exist on Storybook's origin. */
export function Link({ children, href, asChild, style }: { children: ReactNode; href: string; asChild?: boolean; style?: StyleProp<TextStyle> }) {
  if (asChild) return cloneElement(children as ReactElement<{ href?: string }>, { href });
  return createElement(Text, { href, accessibilityRole: "link", style } as TextProps & { href: string }, children);
}
