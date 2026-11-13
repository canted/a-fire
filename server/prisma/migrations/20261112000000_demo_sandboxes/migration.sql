-- AlterTable
ALTER TABLE "users" ADD COLUMN     "demo_generation_id" INTEGER;

-- AlterTable
ALTER TABLE "one_time_tokens" ADD COLUMN     "demo_session_id" TEXT;

-- CreateTable
CREATE TABLE "demo_sandboxes" (
    "id" SERIAL NOT NULL,
    "label" TEXT NOT NULL,
    "active_generation_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_sandboxes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_generations" (
    "id" SERIAL NOT NULL,
    "sandbox_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'provisioning',
    "template_version" TEXT NOT NULL,
    "manifest" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_generations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_grants" (
    "id" TEXT NOT NULL,
    "sandbox_id" INTEGER NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "demo_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demo_sessions" (
    "id" TEXT NOT NULL,
    "grant_id" TEXT NOT NULL,
    "generation_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "demo_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "demo_generations_sandbox_id_idx" ON "demo_generations"("sandbox_id");

-- CreateIndex
CREATE UNIQUE INDEX "demo_grants_secret_hash_key" ON "demo_grants"("secret_hash");

-- CreateIndex
CREATE INDEX "demo_grants_sandbox_id_idx" ON "demo_grants"("sandbox_id");

-- CreateIndex
CREATE INDEX "demo_sessions_generation_id_idx" ON "demo_sessions"("generation_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_demo_generation_id_fkey" FOREIGN KEY ("demo_generation_id") REFERENCES "demo_generations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "one_time_tokens" ADD CONSTRAINT "one_time_tokens_demo_session_id_fkey" FOREIGN KEY ("demo_session_id") REFERENCES "demo_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_generations" ADD CONSTRAINT "demo_generations_sandbox_id_fkey" FOREIGN KEY ("sandbox_id") REFERENCES "demo_sandboxes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_grants" ADD CONSTRAINT "demo_grants_sandbox_id_fkey" FOREIGN KEY ("sandbox_id") REFERENCES "demo_sandboxes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_sessions" ADD CONSTRAINT "demo_sessions_grant_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "demo_grants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_sessions" ADD CONSTRAINT "demo_sessions_generation_id_fkey" FOREIGN KEY ("generation_id") REFERENCES "demo_generations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demo_sessions" ADD CONSTRAINT "demo_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

