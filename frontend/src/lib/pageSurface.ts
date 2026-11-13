type PageSurface = { background?: string; foreground?: string };
const owners = new Map<symbol, PageSurface>();
let saved:
  | {
      background: string;
      foreground: string;
      surface: string;
      ink: string;
      rootBackground: string;
      bodyBackground: string;
      theme: HTMLMetaElement;
      themeContent: string | null;
      createdTheme: boolean;
      observer: MutationObserver;
    }
  | undefined;

function apply() {
  if (!saved) return;
  const root = document.documentElement;
  const custom = [...owners.values()]
    .filter((owner) => owner.background || owner.foreground)
    .at(-1);
  const background = custom?.background ?? saved.background;
  root.style.setProperty("--color-surface", background);
  root.style.setProperty("--color-ink", custom?.foreground ?? saved.foreground);
  // Browser safe areas and Safari chrome require the resolved page color.
  const probe = document.createElement("span");
  probe.style.backgroundColor = background;
  document.body.append(probe);
  const resolved = getComputedStyle(probe).backgroundColor;
  probe.remove();
  root.style.backgroundColor = resolved;
  document.body.style.backgroundColor = resolved;
  saved.theme.content = resolved;
}

/** One owner for document, safe-area, app-bar and Safari theme colors. Nested pages override the shell. */
export function registerPageSurface(background?: string, foreground?: string) {
  const root = document.documentElement;
  if (!saved) {
    const computed = getComputedStyle(root);
    const existing = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    const theme = existing ?? document.createElement("meta");
    if (!existing) {
      theme.name = "theme-color";
      document.head.append(theme);
    }
    const observer = new MutationObserver(apply);
    saved = {
      background: computed.getPropertyValue("--color-surface").trim(),
      foreground: computed.getPropertyValue("--color-ink").trim(),
      surface: root.style.getPropertyValue("--color-surface"),
      ink: root.style.getPropertyValue("--color-ink"),
      rootBackground: root.style.backgroundColor,
      bodyBackground: document.body.style.backgroundColor,
      theme,
      themeContent: theme.getAttribute("content"),
      createdTheme: !existing,
      observer,
    };
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-app-theme"],
    });
  }
  const id = Symbol("page-surface");
  owners.set(id, { background, foreground });
  apply();
  return () => {
    owners.delete(id);
    if (owners.size) {
      apply();
      return;
    }
    if (!saved) return;
    saved.observer.disconnect();
    if (saved.surface) root.style.setProperty("--color-surface", saved.surface);
    else root.style.removeProperty("--color-surface");
    if (saved.ink) root.style.setProperty("--color-ink", saved.ink);
    else root.style.removeProperty("--color-ink");
    root.style.backgroundColor = saved.rootBackground;
    document.body.style.backgroundColor = saved.bodyBackground;
    if (saved.createdTheme) saved.theme.remove();
    else if (saved.themeContent === null)
      saved.theme.removeAttribute("content");
    else saved.theme.content = saved.themeContent;
    saved = undefined;
  };
}
