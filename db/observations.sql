-- A valid observation is a completed interval, never an open timer.
-- Keep legacy history untouched. Its counters cannot reconstruct time in posture.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS posture_observations (
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  session_id uuid NOT NULL,
  activity text NOT NULL CHECK (activity IN ('Studying','Browsing','Multimedia')),
  started_at timestamptz NOT NULL,
  ended_at timestamptz NOT NULL,
  bad_posture boolean NOT NULL,
  too_close boolean NOT NULL,
  PRIMARY KEY (user_id,event_id),
  CHECK (ended_at > started_at AND ended_at <= started_at + interval '5 seconds'),
  EXCLUDE USING gist (user_id WITH =, tstzrange(started_at,ended_at,'[)') WITH &&)
);
CREATE INDEX IF NOT EXISTS observations_recent ON posture_observations (user_id,ended_at);
