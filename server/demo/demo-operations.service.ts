import { createHash } from "node:crypto"
import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../prisma/prisma.service"
import { DemoProvisioner } from "./demo-provisioner.service"
import { assertDemoDeployment } from "./demo-config"
import { demoLock } from "./demo-locks"
@Injectable()
export class DemoOperations {
  @Inject(PrismaService) private readonly prisma!: PrismaService
  @Inject(DemoProvisioner) private readonly provisioner!: DemoProvisioner
  async create(label: string) {
    assertDemoDeployment()
    if (!label.trim() || label.length > 100) throw new Error("Choose a short demo label")
    let id = 0
    const labelLock = -Math.max(1, createHash("sha256").update(label).digest().readUInt32BE(0) >>> 1)
    await demoLock(labelLock, "operation", async () => {
      const sandbox = await this.prisma.demoSandbox.findFirst({ where: { label }, orderBy: { id: "asc" } }) ?? await this.prisma.demoSandbox.create({ data: { label } })
      id = sandbox.id
      if (!sandbox.active_generation_id) await this.reset(id)
    })
    return id
  }
  async reset(id: number) {
    assertDemoDeployment()
    await demoLock(id, "operation", async () => {
      const sandbox = await this.prisma.demoSandbox.findUniqueOrThrow({ where: { id } })
      const staged = await this.prisma.demoGeneration.findFirst({ where: { sandbox_id: id, status: "ready", ...(sandbox.active_generation_id ? { id: { not: sandbox.active_generation_id } } : {}) }, orderBy: { id: "desc" } })
      const built = staged ? { generationId: staged.id } : await this.provisioner.provision(id)
      await demoLock(id, "swap", () => this.prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM demo_sandboxes WHERE id = ${id} FOR UPDATE`
        const previous = await tx.demoSandbox.findUniqueOrThrow({ where: { id } })
        await tx.demoSandbox.update({ where: { id }, data: { active_generation_id: built.generationId } })
        if (previous.active_generation_id) {
          await tx.demoSession.updateMany({ where: { generation_id: previous.active_generation_id }, data: { revoked_at: new Date() } })
          await tx.demoGeneration.update({ where: { id: previous.active_generation_id }, data: { status: "retired" } })
        }
      }))
    })
  }
  async revoke(grantId: string) {
    assertDemoDeployment()
    const grant = await this.prisma.demoGrant.findUniqueOrThrow({ where: { id: grantId } })
    await demoLock(grant.sandbox_id, "swap", () => this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM demo_sandboxes WHERE id = ${grant.sandbox_id} FOR UPDATE`
      await tx.demoGrant.update({ where: { id: grantId }, data: { revoked_at: new Date() } })
      await tx.demoSession.updateMany({ where: { grant_id: grantId }, data: { revoked_at: new Date() } })
    }))
  }
}
