
-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "next_attempt_at" TIMESTAMPTZ(6) NOT NULL,
    "sent_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claim_token" UUID,
    "lease_expires_at" TIMESTAMPTZ(6),
    "provider_message_id" VARCHAR(255),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_status_next_attempt_at_idx"
ON "notifications"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "notifications_status_lease_expires_at_idx"
ON "notifications"("status", "lease_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_booking_id_recipient_id_type_channel_key"
ON "notifications"("booking_id", "recipient_id", "type", "channel");

-- AddForeignKey
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_booking_id_fkey"
FOREIGN KEY ("booking_id") REFERENCES "bookings"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_recipient_id_fkey"
FOREIGN KEY ("recipient_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enforce valid notification statuses
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_status_allowed"
CHECK ("status" IN ('pending', 'processing', 'sent', 'failed', 'cancelled'));

-- Enforce supported notification type
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_type_allowed"
CHECK ("type" = 'session_reminder');

-- Enforce supported notification channel
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_channel_allowed"
CHECK ("channel" = 'email');

-- Enforce a maximum of three delivery attempts
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_attempts_valid"
CHECK ("attempts" BETWEEN 0 AND 3);

-- A processing notification must have both worker claim fields.
-- All other notification states must have neither field.
ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_worker_lease_consistent"
CHECK (
    (
        "status" = 'processing'
        AND "claim_token" IS NOT NULL
        AND "lease_expires_at" IS NOT NULL
    )
    OR
    (
        "status" <> 'processing'
        AND "claim_token" IS NULL
        AND "lease_expires_at" IS NULL
    )
);
