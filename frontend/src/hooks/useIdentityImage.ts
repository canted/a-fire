import { useMediaSource } from "./useMediaSource";
import useSWR from "swr";
import { identityImageSize } from "../lib/identityImageSize";

/** Native image requests need the same session as API requests; web uses cookies. */
export function useIdentityImage(url?: string | null) {
  const source = useMediaSource(url).data;
  const dimensions = useSWR(
    source ? ["identity-image-size", source.uri] : null,
    () => identityImageSize(source!),
  );
  return source ? { ...source, ...dimensions.data, dimensionError: Boolean(dimensions.error) } : undefined;
}
