-- Single scoring rule for dashboard, AI and both rankings. CURRENT_TIMESTAMP
-- stays constant for this statement, including observations at window edges.
CREATE OR REPLACE VIEW weekly_quality AS
WITH clipped AS (
 SELECT user_id, NOT (bad_posture OR too_close) AS good,
   EXTRACT(epoch FROM least(ended_at, now()) -
     greatest(started_at, now() - interval '168 hours')) AS seconds
 FROM posture_observations
 WHERE ended_at > now() - interval '168 hours' AND started_at < now()
), totals AS (
 SELECT user_id, sum(seconds) AS tracked_seconds,
   sum(CASE WHEN good THEN seconds ELSE 0 END) AS good_seconds
 FROM clipped GROUP BY user_id
)
SELECT user_id, tracked_seconds, good_seconds,
 CASE WHEN tracked_seconds >= 60 THEN round(100 * good_seconds / tracked_seconds)::integer END AS score
FROM totals;
