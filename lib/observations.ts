import { query } from './db';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type Observation = {
  sessionId: string;
  eventId: string;
  activity: string;
  startMs: number;
  endMs: number;
  badPosture: boolean;
  tooClose: boolean;
};

export function validObservation(value: unknown, now = Date.now()): value is Observation {
  if (!value || typeof value !== 'object') return false;
  const o = value as Observation;
  return (
    typeof o.sessionId === 'string' &&
    uuid.test(o.sessionId) &&
    typeof o.eventId === 'string' &&
    uuid.test(o.eventId) &&
    ['Studying', 'Browsing', 'Multimedia'].includes(o.activity) &&
    Number.isSafeInteger(o.startMs) &&
    Number.isSafeInteger(o.endMs) &&
    o.endMs > o.startMs &&
    o.endMs - o.startMs <= 5000 &&
    o.startMs >= now - 86400000 &&
    o.endMs <= now + 5000 &&
    typeof o.badPosture === 'boolean' &&
    typeof o.tooClose === 'boolean'
  );
}

export async function recordObservation(userId: number, o: Observation) {
  const params = [
    userId,
    o.eventId,
    o.sessionId,
    o.activity,
    new Date(o.startMs),
    new Date(o.endMs),
    o.badPosture,
    o.tooClose,
  ];
  const result = await query(
    `
    INSERT INTO posture_observations
      (user_id,event_id,session_id,activity,started_at,ended_at,bad_posture,too_close)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT DO NOTHING`,
    params,
  );
  if (result.rowCount === 1) return 'saved';
  // A separate statement sees the winner even when concurrent writers raced.
  const match = await query(
    `
    SELECT 1 FROM posture_observations WHERE user_id=$1 AND event_id=$2 AND
      session_id=$3 AND activity=$4 AND started_at=$5 AND ended_at=$6 AND
      bad_posture=$7 AND too_close=$8`,
    params,
  );
  return match.rowCount ? 'duplicate' : 'conflict';
}
