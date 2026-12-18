-- Run in a disposable test database after applying db/auth.sql.
BEGIN;
INSERT INTO users(email) VALUES ('existing@example.test');
DO $$
BEGIN
  BEGIN
    INSERT INTO users(email) VALUES (' Existing@EXAMPLE.test ');
    RAISE EXCEPTION 'Normalized duplicates must be rejected';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
END $$;
ROLLBACK;
