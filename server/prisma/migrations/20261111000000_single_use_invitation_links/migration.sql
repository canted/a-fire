-- AlterTable
ALTER TABLE "invites" ADD COLUMN     "claimed_by_user_id" INTEGER,
ALTER COLUMN "email" DROP NOT NULL;
