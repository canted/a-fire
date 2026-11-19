import { Pool, type PoolClient } from "pg"
// Separate from Prisma: an admission lock must not consume a connection needed by the handler.
const pools = new Map<string, Pool>()
export async function demoLock(id: number, kind: "request" | "socket" | "delivery" | "label" | "operation" | "swap", work: () => Promise<unknown>) {
  const poolKey = kind
  let pool = pools.get(poolKey)
  if (!pool) { pool = new Pool({ connectionString: process.env.DATABASE_URL, max: ["request", "delivery", "socket"].includes(kind) ? 8 : 2, connectionTimeoutMillis: 10_000 }); pools.set(poolKey, pool) }
  const client: PoolClient = await pool.connect()
  const namespace = kind === "label" ? 8823 : kind === "operation" ? 8822 : 8821
  const shared = ["request", "delivery", "socket"].includes(kind) ? "_shared" : ""
  try {
    await client.query("SET statement_timeout = '30s'")
    if (kind === "operation" || kind === "label") {
      const result = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1::int,$2::int) AS locked", [namespace, id])
      if (!result.rows[0].locked) throw new Error("A demo operation is already running")
    } else await client.query(`SELECT pg_advisory_lock${shared}($1::int,$2::int)`, [namespace, id])
    return await work()
  } finally {
    // Closing a failed connection also releases any session locks.
    try { await client.query(`SELECT pg_advisory_unlock${shared}($1::int,$2::int)`, [namespace, id]); client.release() }
    catch { client.release(true) }
  }
}
export async function closeDemoLocks() { await Promise.all([...pools.values()].map(p => p.end())); pools.clear() }
