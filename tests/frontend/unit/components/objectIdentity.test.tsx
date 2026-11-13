import { afterEach, expect, it, vi } from "vitest";
import type { Root } from "react-dom/client";

vi.mock("../../../../frontend/node_modules/react-native", async () => {
  const { createElement: h } =
    (await import(String("../../../../frontend/node_modules/react/index.js"))) as typeof import("react");
  const flat = (style: any): any =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {};
  return {
    StyleSheet: { create: (value: unknown) => value },
    Text: ({ children, style, numberOfLines, accessibilityRole, ref }: any) =>
      h(
        "span",
        {
          ref,
          role: accessibilityRole === "header" ? "heading" : undefined,
          "data-style": JSON.stringify(flat(style)),
          "data-lines": numberOfLines,
        },
        children,
      ),
    View: ({ children, style }: any) =>
      h("div", { "data-style": JSON.stringify(flat(style)) }, children),
  };
});
vi.mock("../../../../frontend/src/components/UserAvatar", async () => {
  const { createElement: h } =
    (await import(String("../../../../frontend/node_modules/react/index.js"))) as typeof import("react");
  return {
    UserAvatar: ({ username, avatarUrl, size }: any) =>
      h("i", {
        "data-avatar": username,
        "data-url": avatarUrl,
        "data-size": size,
      }),
  };
});
const {
  createElement: h,
  act,
  createRef,
} = (await import(String("../../../../frontend/node_modules/react/index.js"))) as typeof import("react");
const { createRoot } =
  (await import(String("../../../../frontend/node_modules/react-dom/client.js"))) as typeof import("react-dom/client");
const { ObjectIdentity, ObjectName } =
  await import("../../../../frontend/src/components/ObjectIdentity");
const { UserIdentity, UserIdentityName } =
  await import("../../../../frontend/src/components/UserIdentity");
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root;
afterEach(async () => {
  await act(async () => root?.unmount());
});
async function render(element: React.ReactNode) {
  const host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(element));
  return host;
}
const style = (node: Element) => JSON.parse(node.getAttribute("data-style")!);

it("owns icon/name geometry while the caller retains its trailing controls", async () => {
  const host = await render(
    h(
      "button",
      null,
      h(
        ObjectIdentity,
        {
          icon: (size) => h("i", { "data-icon-size": size }),
          numberOfLines: 1,
          style: { flex: 1, gap: 99 },
          nameStyle: { fontSize: 99, lineHeight: 99, fontFamily: "Lato" },
        },
        "A long Room name",
      ),
      h("b", null, "3"),
    ),
  );
  const button = host.firstElementChild!;
  expect([...button.children].map((n) => n.tagName)).toEqual(["DIV", "B"]);
  const identity = button.children[0];
  expect(style(identity)).toMatchObject({ flex: 1, gap: 8 });
  expect(host.querySelector("i")!.getAttribute("data-icon-size")).toBe("24");
  const name = host.querySelector("span")!;
  expect(style(name)).toMatchObject({
    fontSize: 18,
    lineHeight: 24,
    fontFamily: "BarlowCondensedSemibold",
  });
  expect(name.getAttribute("data-lines")).toBe("1");
});

it("retains heading refs and caller-controlled wrapping", async () => {
  const ref = createRef<any>();
  const host = await render(
    h(
      ObjectName,
      { ref, accessibilityRole: "header", numberOfLines: 2, size: "heading" },
      "Room title",
    ),
  );
  expect(ref.current).toBe(host.firstElementChild);
  expect(ref.current.getAttribute("role")).toBe("heading");
  expect(ref.current.getAttribute("data-lines")).toBe("2");
  expect(style(ref.current)).toMatchObject({ fontSize: 24, lineHeight: 32 });
});

it("adapts Wall identities and inline feedback names to the common typography", async () => {
  const host = await render(
    h(
      "section",
      null,
      h(UserIdentity, {
        username: "Maya",
        avatarUrl: "/private-avatar",
        size: "standard",
      }),
      h(
        "p",
        null,
        h(UserIdentityName, { username: "Maya", compact: true, inline: true }),
        " shared feedback",
      ),
    ),
  );
  const avatar = host.querySelector("i")!;
  expect(avatar.getAttribute("data-url")).toBe("/private-avatar");
  expect(avatar.getAttribute("data-size")).toBe("24");
  const names = host.querySelectorAll("span");
  expect(style(names[0])).toMatchObject({
    fontSize: 18,
    fontFamily: "BarlowCondensedBold",
    lineHeight: 24,
  });
  expect(style(names[1])).toMatchObject({
    fontSize: 15,
    fontFamily: "BarlowCondensedBold",
  });
  expect(names[1].hasAttribute("data-lines")).toBe(false);
  expect(style(names[1]).flex).toBeUndefined();
});

it.each([
  ["compact", 12, 16, 4],
  ["small", 15, 20, 6],
  ["standard", 18, 24, 8],
  ["navigation", 21, 28, 8],
  ["heading", 24, 32, 10],
] as const)(
  "uses matching icon and label geometry for the %s variant",
  async (size, fontSize, iconSize, gap) => {
    const host = await render(
      h(
        ObjectIdentity,
        {
          size,
          icon: (value) => h("i", { "data-icon-size": value }),
          supporting: h("small", null, "Making music"),
        },
        "Studio",
      ),
    );
    expect(style(host.firstElementChild!)).toMatchObject({
      gap,
      alignItems: "flex-start",
    });
    expect(host.querySelector("i")!.getAttribute("data-icon-size")).toBe(
      String(iconSize),
    );
    expect(style(host.querySelector("span")!)).toMatchObject({
      fontSize,
      lineHeight: iconSize,
    });
    expect(host.querySelector("small")!.textContent).toBe("Making music");
    expect(
      [...host.querySelector("span")!.parentElement!.children].map(
        (n) => n.tagName,
      ),
    ).toEqual(["SPAN", "SMALL"]);
  },
);
