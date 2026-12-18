-- Use psql -f. Any failure rolls back the whole upgrade.
\set ON_ERROR_STOP on
BEGIN;
\ir auth.sql
\ir observations.sql
\ir quality.sql
\ir friends.sql
COMMIT;
