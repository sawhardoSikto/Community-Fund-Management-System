-- PostgreSQL, before deploying with DB_SYNCHRONIZE=false.
BEGIN;

CREATE TABLE IF NOT EXISTS share_settings (
  id integer PRIMARY KEY,
  "sharePrice" integer NOT NULL
);
INSERT INTO share_settings (id, "sharePrice") VALUES (1, 200) ON CONFLICT DO NOTHING;

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "shareCount" integer;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "chargeHistory" jsonb NOT NULL DEFAULT '{}';
UPDATE "user"
SET "shareCount" = CASE WHEN role = 'super_admin' THEN 0 ELSE GREATEST(1, "monthlyAmount" / 200) END
WHERE "shareCount" IS NULL;

CREATE TABLE IF NOT EXISTS account_head (
  id serial PRIMARY KEY,
  type varchar NOT NULL,
  name varchar NOT NULL,
  "normalizedName" varchar NOT NULL,
  UNIQUE (type, "normalizedName")
);
ALTER TABLE expense ADD COLUMN IF NOT EXISTS "headId" integer REFERENCES account_head(id) ON DELETE RESTRICT;
ALTER TABLE payment ADD COLUMN IF NOT EXISTS "headId" integer REFERENCES account_head(id) ON DELETE RESTRICT;
ALTER TABLE payment ADD COLUMN IF NOT EXISTS "fineAmount" numeric(10,2);
ALTER TABLE monthly_sheet ADD COLUMN IF NOT EXISTS "totalOtherIncome" numeric(10,2) NOT NULL DEFAULT 0;
-- PaymentsService backfills the fine amounts for legacy receipts on startup.
COMMIT;
