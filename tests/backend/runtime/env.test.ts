import { ensureDatabaseUrl, sessionSigningSecret } from "@server/runtime/env";

describe("runtime/env", () => {
  const original = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = original;
  });

  it("throws when missing", () => {
    delete process.env.DATABASE_URL;
    expect(() => ensureDatabaseUrl()).toThrow("DATABASE_URL is required");
  });

  it("passes when set", () => {
    process.env.DATABASE_URL = "postgres://example";
    expect(() => ensureDatabaseUrl()).not.toThrow();
  });
});

describe("production session signing", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("refuses the development fallback or a short key in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("JWT_SECRET", "");
    expect(() => sessionSigningSecret()).toThrow("Production requires JWT_SECRET");
    vi.stubEnv("JWT_SECRET", "short");
    expect(() => sessionSigningSecret()).toThrow("Production requires JWT_SECRET");
    vi.stubEnv("JWT_SECRET", "a-strong-key-with-at-least-thirty-two-characters");
    expect(sessionSigningSecret()).toBe(process.env.JWT_SECRET);
  });
  it("preserves local development without a configured key", () => {
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("JWT_SECRET", "");
    expect(sessionSigningSecret()).toBe("dev-secret");
  });
});
