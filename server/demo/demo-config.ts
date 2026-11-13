/** Demo support is opt-in and cannot target an ordinary application database. */
export function demoEnabled() { return process.env.DEMO_MODE === "isolated" }
export function assertDemoDeployment() {
  if (!demoEnabled()) throw new Error("Set DEMO_MODE=isolated for a dedicated demo deployment")
  const url = new URL(process.env.DATABASE_URL ?? "")
  const name = url.pathname.slice(1)
  const isolatedTest = process.env.NODE_ENV === "test" && /(?:^|[_-])test(?:$|[_-])/.test(name)
  if ((!/^afire_demo(?:_|$)/.test(name) && !isolatedTest) || [...url.searchParams.keys()].some(key => ["host", "database", "dbname", "service"].includes(key)))
    throw new Error("Demo requires a dedicated afire_demo database")
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("Demo requires its own JWT_SECRET of at least 32 characters")
}
