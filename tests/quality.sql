\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE uid integer;
DECLARE t timestamptz := now() - interval '2 hours';
BEGIN
 INSERT INTO users(email,score) VALUES('quality@example.test',100) RETURNING id INTO uid;
 -- Historical penalties, including a missed stop, are never sampled.
 INSERT INTO history(user_id,start_date,bad_pos) VALUES(uid,t,143);
 IF EXISTS(SELECT FROM weekly_quality WHERE user_id=uid) THEN RAISE EXCEPTION 'scored idle account'; END IF;
 INSERT INTO posture_observations
 SELECT uid,gen_random_uuid(),gen_random_uuid(),'Studying',t+i*interval '5 seconds',
   t+(i+1)*interval '5 seconds',i<3,i<3 FROM generate_series(0,10) i;
 IF (SELECT score FROM weekly_quality WHERE user_id=uid) IS NOT NULL THEN RAISE EXCEPTION 'premature ranking'; END IF;
 INSERT INTO posture_observations VALUES(uid,gen_random_uuid(),gen_random_uuid(),'Browsing',t+interval '55 seconds',t+interval '60 seconds',false,false);
 IF (SELECT score FROM weekly_quality WHERE user_id=uid) IS DISTINCT FROM 75 THEN RAISE EXCEPTION 'duplicate penalty or wrong score'; END IF;
 INSERT INTO posture_observations VALUES(uid,gen_random_uuid(),gen_random_uuid(),'Studying',now()-interval '168 hours 2 seconds',now()-interval '168 hours' + interval '2 seconds',true,false);
 IF (SELECT tracked_seconds FROM weekly_quality WHERE user_id=uid) IS DISTINCT FROM 62 THEN RAISE EXCEPTION 'bad boundary'; END IF;
 UPDATE posture_observations SET started_at=started_at-interval '8 days',ended_at=ended_at-interval '8 days' WHERE user_id=uid;
 IF EXISTS(SELECT FROM weekly_quality WHERE user_id=uid) THEN RAISE EXCEPTION 'expired time counted'; END IF;
END $$;
ROLLBACK;
