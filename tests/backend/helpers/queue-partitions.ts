import type { Client } from "pg"

/** Repair empty partitions left by historical fixtures that deleted queue rows. */
export async function cleanupOrphanQueuePartitions(client: Client) {
  const exists = await client.query("SELECT to_regclass('pgboss.job') AS relation")
  if (!exists.rows[0].relation) return
  const { rows } = await client.query<{ name: string }>(`
    SELECT child.relname AS name
    FROM pg_inherits inheritance
    JOIN pg_class child ON child.oid = inheritance.inhrelid
    JOIN pg_namespace namespace ON namespace.oid = child.relnamespace
    WHERE inheritance.inhparent = 'pgboss.job'::regclass AND namespace.nspname = 'pgboss'
      AND NOT EXISTS (SELECT 1 FROM pgboss.queue queue WHERE queue.partition_name = child.relname)
  `)
  // One transaction per partition releases catalog locks between repairs.
  for (const { name } of rows) {
    const table = `pgboss."${name.replaceAll('"', '""')}"`
    await client.query("BEGIN")
    try {
      await client.query(`LOCK TABLE ONLY ${table} IN ACCESS EXCLUSIVE MODE`)
      const present = await client.query(`SELECT EXISTS (SELECT 1 FROM ONLY ${table}) AS present`)
      if (!present.rows[0].present) await client.query(`DROP TABLE ${table}`)
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    }
  }
}
