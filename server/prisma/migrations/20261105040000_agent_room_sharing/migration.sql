-- AlterTable
ALTER TABLE "entries" ADD COLUMN     "automated_sharing" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "agent_connections" ADD COLUMN     "room_id" INTEGER;
