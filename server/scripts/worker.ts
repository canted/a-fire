import { DemoModule } from "../demo/demo.module"
import "reflect-metadata"
import { WorkerHealthService } from "../queue/worker-health.service"
import { NestFactory } from "@nestjs/core"
import { BossWorkerModule } from "../queue/boss-worker.module"
import { ensureDatabaseUrl, sessionSigningSecret } from "../runtime/env"
import { installShutdownHandlers } from "../runtime/shutdown"
import { shutdownPosthog } from "../runtime/posthog"
import { BossService } from "../queue/boss.service"
import { loadEnv } from "../runtime/loadEnv"

async function bootstrap(): Promise<void> {
  const { policy: runtime } = DemoModule.configureRuntime()
  if (runtime.loadEnvironment) loadEnv()
  runtime.assertReady()
  ensureDatabaseUrl()
  sessionSigningSecret()
  const app = await NestFactory.createApplicationContext(BossWorkerModule, { logger: ["error", "warn", "log"] })
  // Nest has finished registering all Boss handlers before advertising readiness.
  await app.get(WorkerHealthService).start()
  installShutdownHandlers(async () => {
    try {
      await app.get(WorkerHealthService).stop()
      // Stop fetching and await running jobs before Nest disconnects Prisma.
      await app.get(BossService).onModuleDestroy()
      await app.close()
    } finally { await shutdownPosthog(); await runtime.shutdown() }
  })
}

bootstrap().catch(error => { console.error(error); process.exit(1) })
