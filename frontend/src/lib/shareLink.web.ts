/** Share the frontend origin, including when the development API uses another port. */
export async function shareAppLink(path: string) {
  await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
  return "Link copied.";
}
