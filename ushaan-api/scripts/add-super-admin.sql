-- Apply once before deploying the API if DB_SYNCHRONIZE=false.
ALTER TYPE "user_role_enum" ADD VALUE IF NOT EXISTS 'super_admin';
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "isSuspended" boolean NOT NULL DEFAULT false;
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "sessionVersion" integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS "audit_entry" (
  "id" SERIAL PRIMARY KEY,
  "actorId" integer NOT NULL,
  "role" varchar NOT NULL,
  "action" varchar NOT NULL,
  "targetId" integer,
  "createdAt" timestamp NOT NULL DEFAULT now()
);
