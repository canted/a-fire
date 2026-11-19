export function ensureDatabaseUrl(): void {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required")
  }
}

/** Development fallback is never valid in a production process. */
export function sessionSigningSecret(): string {
  const secret = process.env.JWT_SECRET
  if (process.env.NODE_ENV === "production" && (!secret || secret.length < 32)) {
    throw new Error("Production requires JWT_SECRET of at least 32 characters")
  }
  return secret || "dev-secret"
}
