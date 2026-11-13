/** Native responder ownership keeps child controls separate from parent presses. */
export function isContentControl(_event: unknown): boolean {
  return false;
}

/** Native retains its existing independent responder targets; browser click delegation is web-only. */
export function contentNavigationProps(_onOpen: () => void) {
  return {};
}
