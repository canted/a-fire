-- CreateTable
CREATE TABLE "agent_media_tickets" (
    "hash" VARCHAR(64) NOT NULL,
    "connection_id" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_media_tickets_pkey" PRIMARY KEY ("hash")
);

-- CreateIndex
CREATE INDEX "agent_media_tickets_connection_id_idx" ON "agent_media_tickets"("connection_id");

