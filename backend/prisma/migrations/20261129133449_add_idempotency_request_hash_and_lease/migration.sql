-- AlterTable
ALTER TABLE "idempotency_keys" ADD COLUMN     "leaseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "ownerToken" UUID,
ADD COLUMN     "requestHash" VARCHAR(64);
