import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  values: [] as unknown[],
  index: 0,
  signedIn: false,
  restricted: false,
  replace: vi.fn(),
  request: vi.fn(),
  verify: vi.fn(),
  logout: vi.fn().mockResolvedValue(undefined),
  passkey: vi.fn(),
}));
vi.mock("../../../../frontend/node_modules/react", () => ({
  useEffect: (effect: () => void) => effect(),
  useState: (initial: unknown) => [
    state.values[state.index++] ?? initial,
    vi.fn(),
  ],
}));
vi.mock("../../../../frontend/node_modules/expo-router", () => ({
  Redirect: "Redirect",
  useLocalSearchParams: () => state.params,
  useRouter: () => ({ replace: state.replace }),
}));
vi.mock("../../../../frontend/node_modules/react-native", () => ({
  KeyboardAvoidingView: "View",
  ScrollView: "ScrollView",
  Text: "Text",
  View: "View",
  Platform: { OS: "web" },
  StyleSheet: { create: (value: unknown) => value },
}));
vi.mock(
  "../../../../frontend/node_modules/react-native-safe-area-context",
  () => ({ SafeAreaView: "View" }),
);
vi.mock("../../../../frontend/node_modules/expo-status-bar", () => ({
  StatusBar: "StatusBar",
}));
vi.mock("../../../../frontend/src/components/Button", () => ({
  Button: "Button",
}));
vi.mock("../../../../frontend/src/components/Input", () => ({
  Input: "Input",
}));
vi.mock("../../../../frontend/src/components/Fire", () => ({ Fire: "Fire" }));
vi.mock("../../../../frontend/src/styles/layout", () => ({ layout: {} }));
vi.mock("../../../../frontend/src/hooks/useSession", () => ({
  useSession: () => ({ ready: true, signedIn: state.signedIn, restricted: state.restricted }),
  useAuthentication: () => ({
    logout: { trigger: state.logout },
    request: { trigger: state.request },
    verify: { trigger: state.verify },
  }),
}));
vi.mock("../../../../frontend/src/hooks/usePasskeys", () => ({
  usePasskeySignIn: () => ({ trigger: state.passkey, isMutating: false }),
}));
const { SignInScreen } =
  await import("../../../../frontend/src/features/auth/SignInScreen");
function elements(node: any): any[] {
  return node && typeof node === "object"
    ? [node, ...[node.props?.children].flat(Infinity).flatMap(elements)]
    : [];
}
afterEach(() => {
  state.params = {};
  state.values = [];
  state.index = 0;
  state.signedIn = false;
  state.restricted = false;
  vi.clearAllMocks();
});
it("moves a successful code request to the reloadable verification URL with safe intent", async () => {
  state.params = {
    next: "/app/rooms/9/members/7/introductions?introduction=8",
  };
  state.values = ["test@example.com", "", false, null, true];
  elements(SignInScreen())
    .find(
      (item) =>
        item.type === "Button" &&
        (item.props.children?.props?.children ?? item.props.children) ===
          "Sign in",
    )
    .props.onPress();
  await Promise.resolve();
  expect(state.request).toHaveBeenCalledWith({ email: "test@example.com" });
  expect(state.replace).toHaveBeenCalledWith({
    pathname: "/auth/verify",
    params: { email: "test@example.com", next: state.params.next },
  });
});
it("verifies an existing code link without sending another code", async () => {
  state.params = { email: "test@example.com", next: "/app/board/7" };
  state.values = ["test@example.com", "123456"];
  elements(SignInScreen({ initialVerify: true }))
    .find(
      (item) =>
        item.type === "Button" &&
        (item.props.children?.props?.children ?? item.props.children) ===
          "Sign in",
    )
    .props.onPress();
  await Promise.resolve();
  expect(state.verify).toHaveBeenCalledWith({
    email: "test@example.com",
    token: "123456",
  });
  expect(state.request).not.toHaveBeenCalled();
});
it("rejects external signed-in return destinations", () => {
  state.signedIn = true;
  state.params = { next: "https://outside.example" };
  expect(SignInScreen().props.href).toBe("/app");
});
it("requests a code when a verification link is missing its email", () => {
  state.values = ["test@example.com", "", false, null, true];
  const buttons = elements(SignInScreen({ initialVerify: true })).filter(
    (item) => item.type === "Button",
  );
  expect(
    buttons.some(
      (item) =>
        (item.props.children?.props?.children ?? item.props.children) ===
        "Sign in",
    ),
  ).toBe(true);
  expect(
    buttons.some(
      (item) =>
        (item.props.children?.props?.children ?? item.props.children) ===
        "Use a passkey",
    ),
  ).toBe(true);
});

it("starts with email and a secondary passkey action even before any failure", () => {
  const nodes = elements(SignInScreen());
  expect(
    nodes.find((item) => item.type === "Input").props.accessibilityLabel,
  ).toBe("Email address");
  const buttons = nodes.filter((item) => item.type === "Button");
  expect(
    buttons.map(
      (item) => item.props.children?.props?.children ?? item.props.children,
    ),
  ).toEqual(["Sign in", "Use a passkey"]);
  expect(buttons[0].props.disabled).toBe(true);
  expect(buttons[1].props.emphasis).toBe("link");
  expect(buttons[1].props.disabled).toBeFalsy();
});
it("allows explicit passkey sign-in without an email code request", async () => {
  state.passkey.mockResolvedValue(undefined);
  const alternative = elements(SignInScreen()).find(
    (item) =>
      item.type === "Button" &&
      item.props.children?.props?.children === "Use a passkey",
  );
  alternative.props.onPress();
  await Promise.resolve();
  expect(state.passkey).toHaveBeenCalledOnce();
  expect(state.request).not.toHaveBeenCalled();
});

it("gives the standalone sign-in page an identity heading and keeps failure guidance before recovery", () => {
  state.values = ["", "", false, "Sign-in with a passkey failed.", false];
  const nodes = elements(SignInScreen());
  expect(
    nodes.find((item) => item.props.accessibilityRole === "header").props
      .children,
  ).toBe("a fire");
  expect(
    nodes.findIndex((item) => item.props.accessibilityRole === "alert"),
  ).toBeLessThan(nodes.findIndex((item) => item.type === "Button"));
});
it("makes email continuation primary and places passkey retry after it", () => {
  state.values = ["test@example.com", "", false, null, true];
  const nodes = elements(SignInScreen());
  const buttons = nodes.filter((item) => item.type === "Button");
  expect(
    buttons.map(
      (item) => item.props.children?.props?.children ?? item.props.children,
    ),
  ).toEqual(["Sign in", "Use a passkey"]);
  expect(buttons[1].props.emphasis).toBe("link");
});

it("keeps an existing session on the code entry screen until verification", () => {
  state.signedIn = true;
  state.params = { email: "real@example.com" };
  expect(SignInScreen({ initialVerify: true }).type).not.toBe("Redirect");
  expect(state.verify).not.toHaveBeenCalled();
});
it("allows a demo user to start real account sign-in", () => {
  state.signedIn = true;
  state.restricted = true;
  expect(SignInScreen().type).not.toBe("Redirect");
});

it("ends the Expo demo when arriving from a public-site email challenge", () => {
  state.signedIn = true;
  state.restricted = true;
  state.params = { email: "real@example.com" };
  expect(SignInScreen({ initialVerify: true }).type).not.toBe("Redirect");
  expect(state.logout).toHaveBeenCalledOnce();
  expect(state.verify).not.toHaveBeenCalled();
});
