import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
const { request, navigate, passkey } = vi.hoisted(() => ({
  request: vi.fn(),
  navigate: vi.fn(),
  passkey: vi.fn(),
}));
vi.mock("@/hooks/useOtp", () => ({
  useRequestOtpMutation: () => ({ mutateAsync: request, isPending: false }),
}));
vi.mock("../../../../frontend/site/hooks/usePasskeySignIn", () => ({
  usePasskeySignIn: () => ({ mutateAsync: passkey, isPending: false }),
}));
vi.mock("../../../../frontend/site/lib/browserNavigation", () => ({
  assignBrowserLocation: navigate,
}));
vi.mock("@/animations/Fire", () => ({
  Fire: () => <div data-testid="fire" />,
}));
import { SitePage } from "../../../../frontend/site/features/site/SitePage";
beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
});
it("starts with email sign-in and a secondary explicit passkey action", () => {
  render(<SitePage />);
  const email = screen.getByRole("textbox", { name: "Email address" });
  const signin = screen.getByRole("button", { name: /^Sign in$/ });
  const alternative = screen.getByRole("button", { name: "Use a passkey" });
  expect(email.compareDocumentPosition(signin)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(signin.compareDocumentPosition(alternative)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(passkey).not.toHaveBeenCalled();
});
it("requests an email code directly and redirects to verification", async () => {
  request.mockResolvedValue(undefined);
  render(<SitePage />);
  fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
    target: { value: "test@example.com" },
  });
  fireEvent.submit(screen.getByRole("form", { name: "Sign in to A Fire" }));
  expect(request).toHaveBeenCalledWith({ email: "test@example.com" });
  expect(passkey).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith(
      "/auth/verify?email=test%40example.com",
    ),
  );
});
it("keeps email input and retry available after an email failure", async () => {
  request.mockRejectedValue(new Error("Could not send code."));
  render(<SitePage />);
  fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), {
    target: { value: "test@example.com" },
  });
  fireEvent.submit(screen.getByRole("form", { name: "Sign in to A Fire" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not send code.",
  );
  expect(screen.getByRole("textbox")).toHaveValue("test@example.com");
});
it("signs in explicitly with a passkey without requiring an email", async () => {
  passkey.mockResolvedValue(undefined);
  render(<SitePage />);
  fireEvent.click(screen.getByRole("button", { name: "Use a passkey" }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/app"));
  expect(passkey).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
});
it("leaves email immediately available after a failed passkey", async () => {
  passkey.mockRejectedValue(new Error("Sign-in with a passkey failed."));
  render(<SitePage />);
  fireEvent.click(screen.getByRole("button", { name: "Use a passkey" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Sign-in with a passkey failed.",
  );
  expect(screen.getByRole("textbox", { name: "Email address" })).toBeVisible();
  expect(
    screen.getByRole("button", { name: /^Sign in$/ }),
  ).toBeVisible();
});
it("opens the app for an existing session", () => {
  window.localStorage.setItem("refreshToken", "refresh-token");
  render(<SitePage />);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^Sign in$/ }));
  expect(navigate).toHaveBeenCalledWith("/app");
  expect(request).not.toHaveBeenCalled();
});
