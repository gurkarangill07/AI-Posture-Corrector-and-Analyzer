-- Run in an empty disposable test database after installing the schema.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE uid integer;
DECLARE t timestamptz := now() - interval '60 seconds';
DECLARE eid uuid := gen_random_uuid();
BEGIN
  INSERT INTO users(email) VALUES('intervals@example.test') RETURNING id INTO uid;
  INSERT INTO posture_observations VALUES(uid,eid,gen_random_uuid(),'Studying',t,t+interval '2 seconds',false,false);
  BEGIN
    INSERT INTO posture_observations VALUES(uid,eid,gen_random_uuid(),'Studying',t+interval '2 seconds',t+interval '4 seconds',false,false);
    RAISE EXCEPTION 'duplicate accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    INSERT INTO posture_observations VALUES(uid,gen_random_uuid(),gen_random_uuid(),'Studying',t,t+interval '3 seconds',false,false);
    RAISE EXCEPTION 'overlap accepted';
  EXCEPTION WHEN exclusion_violation THEN NULL; END;
  BEGIN
    INSERT INTO posture_observations VALUES(uid,gen_random_uuid(),gen_random_uuid(),'Studying',t,t-interval '1 second',false,false);
    RAISE EXCEPTION 'negative duration accepted';
  EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN
    INSERT INTO posture_observations VALUES(-1,gen_random_uuid(),gen_random_uuid(),'Studying',t,t+interval '1 second',false,false);
    RAISE EXCEPTION 'orphan accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
ROLLBACK;
