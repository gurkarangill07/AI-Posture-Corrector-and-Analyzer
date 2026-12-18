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

-- v1 used lastname as the editable biography. Preserve the source column for
-- review, but copy only once so clearing a bio survives repeated migrations.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute WHERE attrelid = 'users'::regclass
    AND attname = 'bio' AND NOT attisdropped
  ) THEN
    ALTER TABLE users ADD COLUMN bio varchar(500);
    UPDATE users SET bio = lastname WHERE lastname IS NOT NULL;
  END IF;
END $$;

-- A 256px PNG preview, bounded even when stored inline.
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar varchar(400000);
