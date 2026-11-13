import { Image, type ImageURISource } from "react-native";

export function identityImageSize(source: ImageURISource): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const loaded = (width: number, height: number) => {
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) resolve({ width, height });
      else reject(new Error("Image dimensions unavailable"));
    };
    Image.getSizeWithHeaders(source.uri!, source.headers ?? {}, loaded, reject);
  });
}
