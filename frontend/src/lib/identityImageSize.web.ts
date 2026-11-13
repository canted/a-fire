import { Image, type ImageURISource } from "react-native";

/** RN Web's size API reads its image directly instead of relying on a deferred load-event target. */
export function identityImageSize(source: ImageURISource): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(source.uri!, (width, height) => {
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) resolve({ width, height });
      else reject(new Error("Image dimensions unavailable"));
    }, reject);
  });
}
