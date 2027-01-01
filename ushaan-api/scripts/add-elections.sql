-- Apply before deploying the API when DB_SYNCHRONIZE=false.
BEGIN;
CREATE TABLE IF NOT EXISTS "election" (
  "id" SERIAL PRIMARY KEY,
  "title" varchar NOT NULL,
  "positions" jsonb NOT NULL,
  "openedAt" timestamptz,
  "endsAt" timestamptz,
  "electorate" integer NOT NULL DEFAULT 0,
  "turnout" integer NOT NULL DEFAULT 0,
  "tallies" jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE TABLE IF NOT EXISTS "election_voter" (
  "electionId" integer NOT NULL,
  "userId" integer NOT NULL,
  "hasVoted" boolean NOT NULL DEFAULT false,
  PRIMARY KEY ("electionId", "userId")
);
ALTER TABLE "notification" ADD COLUMN IF NOT EXISTS "electionId" integer;
CREATE INDEX IF NOT EXISTS "IDX_notification_election"
  ON "notification" ("electionId") WHERE "electionId" IS NOT NULL;
COMMIT;
