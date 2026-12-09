CREATE TABLE IF NOT EXISTS "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3),
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "demo_safe_whatsapp" BOOLEAN NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");
CREATE INDEX IF NOT EXISTS "customers_archived_at_idx" ON "customers"("archived_at");
CREATE INDEX IF NOT EXISTS "customers_billing_type_idx" ON "customers"("billing_type");
CREATE INDEX IF NOT EXISTS "invoices_due_date_idx" ON "invoices"("due_date");
CREATE INDEX IF NOT EXISTS "invoices_billing_period_idx" ON "invoices"("billing_period");
CREATE INDEX IF NOT EXISTS "payments_customer_id_idx" ON "payments"("customer_id");
CREATE INDEX IF NOT EXISTS "payments_paid_on_idx" ON "payments"("paid_on");
CREATE INDEX IF NOT EXISTS "bills_due_date_idx" ON "bills"("due_date");
CREATE INDEX IF NOT EXISTS "bills_archived_at_idx" ON "bills"("archived_at");
