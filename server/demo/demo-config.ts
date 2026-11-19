/** Shared mode scopes restrictions to demo identities; isolated mode retains its own process. */
export function demoIsolated() { return process.env.DEMO_MODE === "isolated" }
export function demoEnabled() { return demoIsolated() || process.env.DEMO_MODE === "shared" }
export function assertDemoDeployment() {
  if (!demoEnabled()) throw new Error("Set DEMO_MODE=shared or isolated to enable demo operations")
  if (!demoIsolated()) {
    if (!process.env.DEMO_SIGNING_SECRET || process.env.DEMO_SIGNING_SECRET.length < 32) throw new Error("Shared demo requires DEMO_SIGNING_SECRET of at least 32 characters")
    if (!process.env.DEMO_PUBLIC_ORIGIN) throw new Error("Set DEMO_PUBLIC_ORIGIN for shared demo links")
    const origin = new URL(process.env.DEMO_PUBLIC_ORIGIN)
    if (origin.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname)) throw new Error("Demo links require HTTPS")
    return
  }
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("Demo requires its own JWT_SECRET of at least 32 characters")
  const url = new URL(process.env.DATABASE_URL ?? "")
  const name = url.pathname.slice(1)
  const isolatedTest = process.env.NODE_ENV === "test" && /(?:^|[_-])test(?:$|[_-])/.test(name)
  if ((!/^afire_demo(?:_|$)/.test(name) && !isolatedTest) || [...url.searchParams.keys()].some(key => ["host", "database", "dbname", "service"].includes(key)))
    throw new Error("Demo requires a dedicated afire_demo database")
  if (process.env.NODE_ENV !== "test") {
    const backend = process.env.UPLOADS_STORAGE_BACKEND
    if (backend === "local" ? !process.env.UPLOADS_STORAGE_ROOT : backend !== "s3" || !process.env.AWS_S3_BUCKET || process.env.AWS_S3_BUCKET === "afire")
      throw new Error("Set a dedicated demo storage root or bucket explicitly")
  }
}
