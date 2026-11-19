import { V2RoomsModule } from "../api/v2/rooms/rooms.module"
import { DemoScopeService } from "./demo-scope.service"
import { DemoOperations } from "./demo-operations.service"
import { Global, Module } from "@nestjs/common"
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core"
import { PrismaModule } from "../prisma/prisma.module"
import { APPLICATION_POLICY_EXTENSION } from "../runtime/application-policy"
import { installRuntimePolicy, runtimePolicy } from "../runtime/runtime-policy"
import { demoEnabled, demoIsolated, assertDemoDeployment } from "./demo-config"
import { closeDemoLocks } from "./demo-locks"
import { DemoAccessService } from "./demo-access.service"
import { DemoApplicationPolicy } from "./demo-application-policy"
import { DemoHttpGuard, DemoHttpInterceptor } from "./demo-http"
import { AuthModule } from "../api/v1/auth/auth.module"
import { ProjectsModule } from "../api/v1/projects/projects.module"
import { EntriesModule } from "../api/v1/entries/entries.module"
import { RoomsModule } from "../api/v1/rooms/rooms.module"
import { RepliesModule } from "../api/v1/replies/replies.module"
import { UploadsModule } from "../api/v1/uploads/uploads.module"
import { BoardsModule } from "../api/v1/boards/boards.module"
import { StorageModule } from "../storage/storage.module"
import { ImagesModule } from "../uploads/images/images.module"
import { AudioProcessor } from "../uploads/audio/audio.processor"
import { DemoProvisioner } from "./demo-provisioner.service"
import { DemoController } from "./demo.controller"
/** Dependency-light policy registration, usable by API, worker and isolated test roots. */
@Global()
@Module({ imports: [PrismaModule], providers: [DemoAccessService, DemoApplicationPolicy, DemoScopeService,
  { provide: APPLICATION_POLICY_EXTENSION, useExisting: DemoApplicationPolicy }],
  exports: [DemoAccessService, DemoScopeService, APPLICATION_POLICY_EXTENSION] })
class DemoPolicyModule {}

/** Demo composition root. Removal order and the retained identity safeguards are
 * documented in ./README.md, "Disabling and removing the demo module".
 * Register runtime() in worker roots; configureRuntime() owns process hooks.
 */
@Module({ imports: [V2RoomsModule, DemoPolicyModule, AuthModule, ProjectsModule, EntriesModule, RoomsModule, RepliesModule, UploadsModule, BoardsModule, StorageModule, ImagesModule],
  providers: [DemoOperations, DemoProvisioner, AudioProcessor,
    { provide: APP_GUARD, useClass: DemoHttpGuard }, { provide: APP_INTERCEPTOR, useClass: DemoHttpInterceptor }],
  controllers: [DemoController], exports: [DemoProvisioner, DemoOperations] })
export class DemoModule {
  static runtime() { return DemoPolicyModule }
  /** Executable startup only. Returns a disposer for embedded/test runtimes. */
  static configureRuntime() {
    const release = installRuntimePolicy({
      get loadEnvironment() { return !demoIsolated() },
      get allowExternalDelivery() { return !demoIsolated() },
      get allowTelemetry() { return !demoIsolated() },
      get allowAgentAuthorization() { return !demoIsolated() },
      get allowCollaborativeNotes() { return !demoIsolated() },
      assertReady() { if (demoEnabled()) assertDemoDeployment() },
      shutdown: closeDemoLocks,
    })
    return { policy: runtimePolicy(), release }
  }
}
