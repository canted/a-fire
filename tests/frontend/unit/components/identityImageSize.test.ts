import { expect, it, vi } from "vitest";
const image = vi.hoisted(() => ({ getSize: vi.fn(), getSizeWithHeaders: vi.fn() }));
vi.mock("../../../../frontend/node_modules/react-native", () => ({ Image: image }));
import { identityImageSize as nativeSize } from "../../../../frontend/src/lib/identityImageSize";
import { identityImageSize as webSize } from "../../../../frontend/src/lib/identityImageSize.web";

it("reads web dimensions through the supported callback API without depending on a load event", async () => {
  image.getSize.mockImplementation((_uri, success) => success(80, 160));
  await expect(webSize({ uri: "https://local.invalid/avatar" })).resolves.toEqual({ width: 80, height: 160 });
});

it("retains authorized native source headers during dimension lookup", async () => {
  const headers = { Authorization: "Bearer synthetic-test-value" };
  image.getSizeWithHeaders.mockImplementation((_uri, receivedHeaders, success) => {
    expect(receivedHeaders).toEqual(headers);
    success(80, 160);
  });
  await expect(nativeSize({ uri: "https://local.invalid/avatar", headers })).resolves.toEqual({ width: 80, height: 160 });
});

it("rejects invalid dimensions and propagates lookup failure for the existing fallback", async () => {
  image.getSize.mockImplementation((_uri, success) => success(0, 160));
  await expect(webSize({ uri: "https://local.invalid/avatar" })).rejects.toThrow("Image dimensions unavailable");
  image.getSize.mockImplementation((_uri, _success, failure) => failure(new Error("unavailable")));
  await expect(webSize({ uri: "https://local.invalid/avatar" })).rejects.toThrow("unavailable");
});
