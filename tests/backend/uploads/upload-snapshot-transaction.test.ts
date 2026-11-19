import { NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { UploadsService } from "@server/api/v1/uploads/uploads.service";
import { withTestDependencies } from "@tests/backend/helpers/service";

it.each(["Post", "Reply", "ChatMessage"] as const)("authorizes a %s snapshot on its existing transaction without borrowing another connection", async sourceType => {
  const source = { id: 7, room_id: 4, user_id: 2, status: "published", creation_origin: null };
  const target = { id: 99, project_id: 8, room_id: null, user_id: 1, status: "draft", creation_origin: "project_feedback" };
  const database = {
    entry: { findUnique: vi.fn(async ({ where }: { where: { id: number } }) => where.id === target.id ? target : source) },
    reply: { findUnique: vi.fn(async () => ({ id: 7, user_id: 2, status: "published", entry: source, chat_message: null })) },
    chatMessage: { findUnique: vi.fn(async () => ({ id: 7, room_id: 4, status: "published" })) },
    project: { findUnique: vi.fn(async () => ({ owner_id: 1, participations: [] })) },
    audioAsset: { findMany: vi.fn(async () => []) },
    videoAsset: { findMany: vi.fn(async () => []) },
  };
  const transaction = database as unknown as Prisma.TransactionClient;
  let allowed = true;
  const access = {
    resolve: vi.fn(async (_room: number, _user: number, _now: Date, db: Prisma.TransactionClient) => {
      expect(db).toBe(transaction);
      return allowed ? { kind: "member" } : null;
    }),
    canReadPublishedChatMessage: vi.fn(async (_message: number, _user: number, _now: Date, db: Prisma.TransactionClient) => {
      expect(db).toBe(transaction);
      return allowed;
    }),
  };
  const root = new Proxy({}, { get() { throw new Error("Snapshot must not acquire a second connection"); } });
  const service = withTestDependencies(new UploadsService(), { prisma: root, circleAccess: access });
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Retained feedback" }] }] };
  await expect(service.copyContentSnapshot(1, { sourceType, sourceId: 7 }, 99, content, null, transaction)).resolves.toEqual({ content, formatData: null });
  expect(sourceType === "ChatMessage" ? access.canReadPublishedChatMessage : access.resolve).toHaveBeenCalledOnce();
  allowed = false;
  await expect(service.copyContentSnapshot(1, { sourceType, sourceId: 7 }, 99, content, null, transaction)).rejects.toBeInstanceOf(NotFoundException);
});
