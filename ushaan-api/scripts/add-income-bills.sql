-- PostgreSQL. Run after add-shares-and-accounts.sql when DB_SYNCHRONIZE=false.
BEGIN;
ALTER TABLE account_head ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE fine ADD COLUMN IF NOT EXISTS "headId" integer REFERENCES account_head(id) ON DELETE RESTRICT;
ALTER TABLE fine ADD COLUMN IF NOT EXISTS "billDate" date;
ALTER TABLE fine ADD COLUMN IF NOT EXISTS month integer;
ALTER TABLE fine ADD COLUMN IF NOT EXISTS year integer;
ALTER TABLE payment ADD COLUMN IF NOT EXISTS "billItems" jsonb;
COMMIT;
