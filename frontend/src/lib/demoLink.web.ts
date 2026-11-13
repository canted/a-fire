// A route replacement may remount the feature. Keep the secret only in memory across that replacement.
let pendingSecret = "";
export function takeDemoLinkSecret() {
  const raw = window.location.hash.slice(1);
  if (raw) pendingSecret = /^[a-zA-Z0-9_-]{43}$/.test(raw) ? raw : "";
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return { secret: pendingSecret, needsCleanRoute: Boolean(raw) };
}
export function clearDemoLinkSecret() { pendingSecret = ""; }
