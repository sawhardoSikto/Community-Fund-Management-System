-- Apply before deploying the API when DB_SYNCHRONIZE=false.
CREATE TABLE IF NOT EXISTS "notification_delivery" (
  "userId" integer NOT NULL,
  "eventKey" varchar NOT NULL,
  PRIMARY KEY ("userId", "eventKey")
);
