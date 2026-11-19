// A route replacement may remount the feature. Keep the secret only in memory across that replacement.
let pendingSecret = "";
export function takeDemoLinkSecret() {
  const url = new URL(window.location.href);
  const keys = url.searchParams.getAll("key");
  const fragment = url.hash.slice(1);
  const hasLink = keys.length > 0 || Boolean(fragment);
  if (hasLink) {
    const raw = keys.length > 0 ? (keys.length === 1 ? keys[0] : "") : fragment;
    pendingSecret = /^[a-zA-Z0-9_-]{43}$/.test(raw) ? raw : "";
  }
  url.searchParams.delete("key");
  window.history.replaceState(window.history.state, "", url.pathname + url.search);
  return { secret: pendingSecret, needsCleanRoute: hasLink };
}
export function clearDemoLinkSecret() { pendingSecret = ""; }
