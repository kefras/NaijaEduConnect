-- DropIndex
DROP INDEX "notifications_status_lease_expires_at_idx";

-- CreateTable
CREATE TABLE "auth_transactions" (
    "id" UUID NOT NULL,
    "state_hash" VARCHAR(255) NOT NULL,
    "nonce_hash" VARCHAR(255) NOT NULL,
    "browser_binding_hash" VARCHAR(255) NOT NULL,
    "encrypted_code_verifier" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "auth_transactions_state_hash_key" ON "auth_transactions"("state_hash");

-- CreateIndex
CREATE INDEX "auth_transactions_expires_at_idx" ON "auth_transactions"("expires_at");
