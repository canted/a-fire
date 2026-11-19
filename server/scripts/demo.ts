import { DemoModule } from "../demo/demo.module"
import "reflect-metadata"
import { NestFactory } from "@nestjs/core"
import { AppModule } from "../app.module"
import { PrismaService } from "../prisma/prisma.service"
import { DemoOperations } from "../demo/demo-operations.service"
import { DemoAccessService } from "../demo/demo-access.service"
import { assertDemoDeployment } from "../demo/demo-config"
import { closeDemoLocks } from "../demo/demo-locks"

async function main() {
  // Intentionally never loads .env: operators must select the target deployment explicitly.
  DemoModule.configureRuntime()
  assertDemoDeployment()
  const [command, arg, days] = process.argv.slice(2)
  if (!["create", "list", "reset", "link", "revoke", "chat"].includes(command ?? "")) throw new Error("Usage: demo create LABEL | list | reset ID | chat ID | link ID [DAYS] | revoke GRANT_ID")
  const origin = new URL(process.env.DEMO_PUBLIC_ORIGIN ?? "http://127.0.0.1:4301")
  if (origin.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(origin.hostname)) throw new Error("Remote demo links require HTTPS")
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] })
  try {
    const operations = app.get(DemoOperations), access = app.get(DemoAccessService), prisma = app.get(PrismaService)
    if (command === "list") {
      const rows = await prisma.demoSandbox.findMany({ select: { id: true, label: true, active_generation_id: true, grants: { select: { id: true, expires_at: true, revoked_at: true } }, generations: { select: { id: true, status: true, template_version: true } } } })
      process.stdout.write(JSON.stringify(rows, null, 2) + "\n"); return
    }
    if (command === "revoke") { await operations.revoke(arg); process.stdout.write("Demo link revoked\n"); return }
    if (command === "chat") { await operations.seedChat(Number(arg)); process.stdout.write("Demo chat seeded\n"); return }
    if (command === "reset") { await operations.reset(Number(arg)); process.stdout.write("Demo reset; existing sessions invalidated\n"); return }
    const sandboxId = command === "create" ? await operations.create(arg ?? "") : Number(arg)
    const { grant, secret } = await access.createGrant(sandboxId, days ? Number(days) : 14)
    process.stdout.write(JSON.stringify({ sandboxId, grantId: grant.id, expiresAt: grant.expires_at, url: `${origin.origin}/auth/demo?key=${encodeURIComponent(secret)}` }, null, 2) + "\n")
  } finally { await app.close(); await closeDemoLocks() }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Demo operation failed"); process.exitCode = 1 })
