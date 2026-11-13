-- AlterTable
ALTER TABLE "agent_capture_receipts" ADD COLUMN     "applied_at" TIMESTAMP(6),
ADD COLUMN     "prepared_content" JSONB,
ADD COLUMN     "session_id" TEXT;

-- CreateTable
CREATE TABLE "agent_capture_sessions" (
    "id" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "project_id" INTEGER NOT NULL,
    "connection_id" TEXT NOT NULL,
    "conversation_key" VARCHAR(36) NOT NULL,
    "entry_id" INTEGER,
    "last_capture_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_capture_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_capture_sessions_connection_id_conversation_key_last__idx" ON "agent_capture_sessions"("connection_id", "conversation_key", "last_capture_at");

