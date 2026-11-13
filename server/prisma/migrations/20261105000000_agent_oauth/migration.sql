-- CreateTable
CREATE TABLE "agent_oauth_clients" (
    "id" TEXT NOT NULL,
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_oauth_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_oauth_requests" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "redirect_uri" TEXT NOT NULL,
    "state" TEXT,
    "challenge" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "code_hash" TEXT,
    "connection_id" TEXT,
    "consumed_at" TIMESTAMP(6),

    CONSTRAINT "agent_oauth_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_oauth_tokens" (
    "hash" VARCHAR(64) NOT NULL,
    "client_id" TEXT NOT NULL,
    "connection_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "consumed_at" TIMESTAMP(6),

    CONSTRAINT "agent_oauth_tokens_pkey" PRIMARY KEY ("hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "agent_oauth_requests_code_hash_key" ON "agent_oauth_requests"("code_hash");

-- CreateIndex
CREATE INDEX "agent_oauth_tokens_connection_id_idx" ON "agent_oauth_tokens"("connection_id");
