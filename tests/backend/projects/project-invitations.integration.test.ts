import "reflect-metadata";
import { expect, it } from "vitest";
import { PrismaService } from "@server/prisma/prisma.service";
import { ProjectsService } from "@server/api/v1/projects/projects.service";

it("persists Project invitations, responses, cancellation and removal with authorized access", async () => {
  const prisma = new PrismaService(), now = new Date(), rollback = new Error("rollback invitation fixture");
  try {
    await prisma.$transaction(async tx => {
      const [owner, member] = await tx.user.createManyAndReturn({ data: ["Owner", "Member"].map(name => ({
        email: `${crypto.randomUUID()}@project-invitations.test`, username: `${name}-${crypto.randomUUID()}`,
        created_at: now, updated_at: now,
      })) });
      const project = await tx.project.create({ data: { owner_id: owner.id, name: "Evening studies", created_at: now, updated_at: now } });
      const service = new ProjectsService();
      Object.assign(service, { prisma: tx });
      await expect(service.invite(project.id, member.id, owner.username!)).rejects.toThrow("Forbidden");
      const invited = await service.invite(project.id, owner.id, member.username!);
      expect(invited.pending_participants).toEqual([{ id: member.id, username: member.username }]);
      expect((await service.listMine(member.id)).projects[0].viewer_participation).toBe("pending");
      expect((await service.show(project.id, member.id)).invitation_only).toBe(true);
      await service.decline(project.id, member.id);
      expect((await service.listMine(member.id)).projects).toEqual([]);
      await expect(service.show(project.id, member.id)).rejects.toThrow("Project not found");
      await service.invite(project.id, owner.id, member.username!);
      await service.removeParticipant(project.id, owner.id, member.id);
      await expect(service.accept(project.id, member.id)).rejects.toThrow("Pending invitation not found");
      await service.invite(project.id, owner.id, member.username!);
      await expect(service.accept(project.id, member.id)).resolves.toMatchObject({ can_add_material: true });
      expect((await service.show(project.id, owner.id)).participants).toEqual([{ id: member.id, username: member.username }]);
      await service.removeParticipant(project.id, owner.id, member.id);
      await expect(service.show(project.id, member.id)).rejects.toThrow("Project not found");
      await expect(service.accept(project.id, member.id)).rejects.toThrow("Pending invitation not found");
      throw rollback;
    });
  } catch (reason) {
    if (reason !== rollback) throw reason;
  } finally {
    await prisma.$disconnect();
  }
});
