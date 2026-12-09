DO $$
BEGIN
  CREATE TYPE "WhatsAppDeliveryStatus" AS ENUM ('pending', 'accepted', 'sent', 'delivered', 'read', 'failed', 'unknown');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "reminders"
ADD COLUMN IF NOT EXISTS "whatsapp_message_id" TEXT,
ADD COLUMN IF NOT EXISTS "whatsapp_delivery_status" "WhatsAppDeliveryStatus",
ADD COLUMN IF NOT EXISTS "whatsapp_message_body" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "reminders_whatsapp_message_id_key" ON "reminders"("whatsapp_message_id");
