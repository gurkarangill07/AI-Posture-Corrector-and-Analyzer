-- Run with psql after loading the original 49d8a7b Database.sql into an empty test database.
\set ON_ERROR_STOP on
INSERT INTO users(email,lastname,username,score) VALUES
 (' Owner@example.test ','Legacy bio','owner',99),('friend@example.test',NULL,'friend',77);
INSERT INTO friends(name,email) VALUES ('owner@example.test','friend@example.test');
INSERT INTO history(user_id,start_date,bad_pos) SELECT id,now(),143 FROM users WHERE username='owner';
\ir ../db/upgrade.sql
UPDATE users SET bio='New bio' WHERE username='owner' AND bio='Legacy bio';
\ir ../db/upgrade.sql
DO $$
BEGIN
 IF (SELECT count(*) FROM friend_links) <> 1
 OR (SELECT count(*) FROM history WHERE bad_pos=143) <> 1
 OR NOT EXISTS(SELECT FROM users WHERE email='owner@example.test' AND bio='New bio' AND score=99)
 OR EXISTS(SELECT FROM weekly_quality)
 THEN RAISE EXCEPTION 'legacy data changed or imported incorrectly'; END IF;
END $$;
