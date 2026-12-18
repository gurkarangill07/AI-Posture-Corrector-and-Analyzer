import { query } from './db';

type Interval = {
  bucket: number;
  activity: string;
  seconds: number;
  bad: number;
  close: number;
  affected: number;
};

export async function dailyStats(id: number, now = Date.now()) {
  const hour = 3600000;
  const from = now - 24 * hour;
  // Split a sample that straddles an hour. No estimates for unobserved hours.
  const { rows } = await query<Interval>(
    `
    WITH bins AS (
      SELECT i, $2::timestamptz + i * interval '1 hour' AS t
      FROM generate_series(0,23) i
    ), clipped AS (
      SELECT i,activity,bad_posture,too_close,
       extract(epoch FROM least(ended_at,t+interval '1 hour')-greatest(started_at,t)) AS duration
      FROM bins JOIN posture_observations ON user_id=$1
        AND ended_at>t AND ended_at<=t+interval '1 hour 5 seconds'
        AND started_at<t+interval '1 hour'
    )
    SELECT i AS bucket,activity,sum(duration)::float8 AS seconds,
     sum(CASE WHEN bad_posture THEN duration ELSE 0 END)::float8 AS bad,
     sum(CASE WHEN too_close THEN duration ELSE 0 END)::float8 AS close,
     sum(CASE WHEN bad_posture OR too_close THEN duration ELSE 0 END)::float8 AS affected
    FROM clipped GROUP BY i,activity`,
    [id, new Date(from)],
  );
  const buckets = Array.from({ length: 24 }, (_, i) => ({
    startMs: from + i * hour,
    trackedSeconds: 0,
    affectedSeconds: 0,
  }));
  const activityBreakdown: Record<string, number> = {};
  let badSeconds = 0,
    closeSeconds = 0,
    affectedSeconds = 0;
  for (const row of rows) {
    const bucket = buckets[row.bucket];
    bucket.trackedSeconds += row.seconds;
    bucket.affectedSeconds += row.affected;
    activityBreakdown[row.activity] = (activityBreakdown[row.activity] ?? 0) + row.seconds;
    badSeconds += row.bad;
    closeSeconds += row.close;
    affectedSeconds += row.affected;
  }
  const {
    rows: [weekly],
  } = await query<{ score: number | null; seconds: number }>(
    'SELECT score,tracked_seconds::float8 AS seconds FROM weekly_quality WHERE user_id=$1',
    [id],
  );
  return {
    from,
    to: now,
    buckets,
    activityBreakdown,
    badSeconds,
    closeSeconds,
    affectedSeconds,
    userScore: weekly?.score ?? null,
    weekSeconds: weekly?.seconds ?? 0,
  };
}
