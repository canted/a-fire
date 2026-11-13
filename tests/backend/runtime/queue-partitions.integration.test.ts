import "reflect-metadata"
import { Client } from "pg"
import { expect, it } from "vitest"
import { BossService } from "@server/queue/boss.service"
import { cleanupOrphanQueuePartitions } from "../helpers/queue-partitions"

it("removes historical empty orphan partitions and preserves registered queues", async () => {
  const boss = new BossService(), client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  await boss.start()
  const orphan = `orphan-${crypto.randomUUID()}`, retained = `retained-${crypto.randomUUID()}`
  let orphanTable: string | undefined
  try {
    for (const name of [orphan, retained]) await client.query("SELECT pgboss.create_queue($1, '{}'::json)", [name])
    const { rows } = await client.query("SELECT name, partition_name FROM pgboss.queue WHERE name = ANY($1)", [[orphan, retained]])
    orphanTable = rows.find(row => row.name === orphan).partition_name
    const retainedTable = rows.find(row => row.name === retained).partition_name
    // Reproduce the old fixture cleanup, which removed only the queue record.
    await client.query("DELETE FROM pgboss.queue WHERE name=$1", [orphan])
    await cleanupOrphanQueuePartitions(client)
    const result = await client.query("SELECT to_regclass($1) AS orphan, to_regclass($2) AS retained", [`pgboss.${orphanTable}`, `pgboss.${retainedTable}`])
    expect(result.rows[0]).toEqual({ orphan: null, retained: `pgboss.${retainedTable}` })
  } finally {
    if (orphanTable) await client.query(`DROP TABLE IF EXISTS pgboss."${orphanTable.replaceAll('"', '""')}"`)
    for (const name of [orphan, retained]) {
      const { rowCount } = await client.query("SELECT 1 FROM pgboss.queue WHERE name=$1", [name])
      if (rowCount) await client.query("SELECT pgboss.delete_queue($1)", [name])
    }
    await boss.onModuleDestroy()
    await client.end()
  }
})
