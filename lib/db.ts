import { Pool, type QueryResultRow } from "pg";

export type HistoryRow = {
  session_id: string;
  user_id: number;
  start_date: Date | string | null;
  end_date: Date | string | null;
  topic: string | null;
  bad_pos: number | null;
  too_close_count: number | null;
  session_time_minutes: number | null;
};

export type StreakRow = {
  id: number;
  streak_id: number;
  strict_count: number | null;
  score: number | null;
};

export type AdviceRow = {
  id: number;
  advice_id: number;
  explain: string | null;
  start_date: Date | string | null;
  end_date: Date | string | null;
};

export type LeaderboardRow = {
  username: string | null;
  score: number | null;
};

export type CoachChatHistoryRow = {
  id: number;
  user_id: number | null;
  user_identifier: string;
  question: string;
  answer: string;
  model: string | null;
  used_fallback: boolean;
  created_at: Date | string | null;
};

export type UserProfileRow = {
  id: number;
  name: string | null;
  lastname: string | null;
  email: string | null;
  username: string | null;
  score: number | null;
};

export type CoachWeeklyRecommendationRow = {
  id: number;
  user_id: number | null;
  user_identifier: string;
  recommendation: string;
  model: string | null;
  source_latest_data_at: Date | string | null;
  generated_at: Date | string | null;
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  allowExitOnIdle: true,
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<{ rows: T[]; rowCount: number }> {
  const result = await pool.query<T>(text, params);
  return { rows: result.rows, rowCount: result.rowCount ?? 0 };
}

function normalizeCoachUserIdentifier(value?: string) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  return normalized || "demo";
}

async function resolveCoachUserRowId(userIdentifier: string): Promise<number | null> {
  if (!userIdentifier.includes("@")) return null;

  const user = await query<{ id: number | null }>(
    `
      SELECT id
      FROM users
      WHERE LOWER(email) = $1
      ORDER BY id DESC
      LIMIT 1;
    `,
    [userIdentifier]
  );

  const id = Number(user.rows[0]?.id ?? 0);
  return id > 0 ? id : null;
}

export async function saveCoachChatMessage(params: {
  userId?: string;
  question: string;
  answer: string;
  model?: string;
  usedFallback?: boolean;
}): Promise<CoachChatHistoryRow | null> {

  const userIdentifier = normalizeCoachUserIdentifier(params.userId);
  const userRowId = await resolveCoachUserRowId(userIdentifier);

  const inserted = await query<CoachChatHistoryRow>(
    `
      INSERT INTO coach_chat_history (
        user_id,
        user_identifier,
        question,
        answer,
        model,
        used_fallback
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *;
    `,
    [
      userRowId,
      userIdentifier,
      params.question,
      params.answer,
      params.model ?? null,
      Boolean(params.usedFallback),
    ]
  );

  return inserted.rows[0] ?? null;
}

export async function getCoachChatHistory(params: {
  userId?: string;
  limit?: number;
}): Promise<CoachChatHistoryRow[]> {
  const userIdentifier = normalizeCoachUserIdentifier(params.userId);
  const rawLimit = Number(params.limit ?? 30);
  const safeLimit = Math.max(1, Math.min(100, Math.floor(rawLimit)));

  const result = await query<CoachChatHistoryRow>(
    `
      SELECT *
      FROM coach_chat_history
      WHERE user_identifier = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2;
    `,
    [userIdentifier, safeLimit]
  );

  // API/UI render chat in chronological order.
  return result.rows.reverse();
}

export async function getLatestCoachWeeklyRecommendation(
  userId?: string
): Promise<CoachWeeklyRecommendationRow | null> {
  const identifier = normalizeCoachUserIdentifier(userId);

  const rec = await query<CoachWeeklyRecommendationRow>(
    `
      SELECT *
      FROM coach_weekly_recommendations
      WHERE user_identifier = $1
      LIMIT 1;
    `,
    [identifier]
  );

  return rec.rows[0] ?? null;
}

export async function upsertCoachWeeklyRecommendation(params: {
  userId?: string;
  recommendation: string;
  model?: string;
  sourceLatestDataAt?: Date | string | null;
}): Promise<CoachWeeklyRecommendationRow | null> {

  const identifier = normalizeCoachUserIdentifier(params.userId);
  const userRowId = await resolveCoachUserRowId(identifier);
  const sourceLatestDataAt = params.sourceLatestDataAt ?? null;

  const saved = await query<CoachWeeklyRecommendationRow>(
    `
      INSERT INTO coach_weekly_recommendations (
        user_id,
        user_identifier,
        recommendation,
        model,
        source_latest_data_at,
        generated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (user_identifier)
      DO UPDATE SET
        user_id = EXCLUDED.user_id,
        recommendation = EXCLUDED.recommendation,
        model = EXCLUDED.model,
        source_latest_data_at = EXCLUDED.source_latest_data_at,
        generated_at = NOW()
      RETURNING *;
    `,
    [
      userRowId,
      identifier,
      params.recommendation,
      params.model ?? null,
      sourceLatestDataAt,
    ]
  );

  return saved.rows[0] ?? null;
}

// Preserve the coach interface. Both issue fields now represent measured seconds.
export async function getUserHistory(email:string, fromTs:number):Promise<HistoryRow[]>{
  const result=await query<HistoryRow>(`
    WITH samples AS (
      SELECT o.*, extract(epoch FROM least(now(),ended_at) -
        greatest(started_at,to_timestamp($2))) AS duration
      FROM posture_observations o JOIN users u ON u.id=o.user_id
      WHERE u.email=$1 AND ended_at>to_timestamp($2) AND started_at<now()
    )
    SELECT session_id,user_id,activity AS topic,
      greatest(min(started_at),to_timestamp($2)) AS start_date,least(max(ended_at),now()) AS end_date,
      sum(CASE WHEN bad_posture THEN duration ELSE 0 END)::float8 AS bad_pos,
      sum(CASE WHEN too_close THEN duration ELSE 0 END)::float8 AS too_close_count,
      (sum(duration)/60)::float8 AS session_time_minutes
    FROM samples GROUP BY user_id,session_id,activity ORDER BY max(ended_at)
  `,[email,fromTs]);
  return result.rows;
}

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  const res = await query<LeaderboardRow>(
    `
      SELECT username, score
      FROM users
      WHERE username IS NOT NULL
      ORDER BY score DESC, id ASC
      LIMIT 200;
    `
  );
  return res.rows;
}

export async function getUserStreak(userId: string): Promise<StreakRow | null> {
  // Schema lacks user linkage; return latest streak as best-effort.
  const res = await query<StreakRow>(
    "SELECT * FROM streak ORDER BY streak_id DESC LIMIT 1;"
  );
  return res.rows[0] ?? null;
}

export async function getAdvice(): Promise<AdviceRow[]> {
  const res = await query<AdviceRow>("SELECT * FROM advice ORDER BY advice_id DESC;");
  return res.rows;
}
