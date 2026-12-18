-- Abort on conflicting identities. Resolve legacy collisions with their owners,
-- never automatically merge accounts or assign someone else's history.
DO $$
BEGIN
  IF EXISTS (
    SELECT lower(btrim(email)) FROM users WHERE email IS NOT NULL
    GROUP BY lower(btrim(email)) HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized emails in users. Resolve conflicts before migrating.';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_normalized_unique ON users (lower(btrim(email)));
UPDATE users SET email = lower(btrim(email)) WHERE email <> lower(btrim(email));

ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash char(64) PRIMARY KEY,
    user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    auth_version bigint NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires_at);
