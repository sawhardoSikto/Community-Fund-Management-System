-- Apply before deploying the API when DB_SYNCHRONIZE=false.
-- The API imports existing ballot labels into an empty list on startup.
CREATE TABLE IF NOT EXISTS election_position (
  id serial PRIMARY KEY,
  name varchar NOT NULL,
  "normalizedName" varchar NOT NULL UNIQUE
);
