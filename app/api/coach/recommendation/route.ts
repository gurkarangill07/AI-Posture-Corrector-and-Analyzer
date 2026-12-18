import { weeklyAdvice, weeklyKey } from "./cache";
import { fallbackTip, summarize, WEEK_MS } from "../metrics";
import { getSession } from "@/lib/auth";
import {
  getLatestCoachWeeklyRecommendation,
  getUserHistory,
  type HistoryRow,
  upsertCoachWeeklyRecommendation,
} from "@/lib/db";

export const runtime = "nodejs";

const DEFAULT_LLM_URL = "http://127.0.0.1:11434";
const DEFAULT_LLM_MODEL = "llama3.2";
const LOCALHOST_URL_ONLY_PATTERN =
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/?$/i;


function parseDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const next = new Date(value);
  return Number.isNaN(next.getTime()) ? null : next;
}

function getLatestHistoryDate(history: HistoryRow[]) {
  let latest: Date | null = null;

  for (const row of history) {
    const candidate = parseDate(row.end_date) ?? parseDate(row.start_date);
    if (!candidate) continue;
    if (!latest || candidate.getTime() > latest.getTime()) {
      latest = candidate;
    }
  }

  return latest;
}

function isInvalidModelContent(content: string) {
  const trimmed = content.trim();
  if (!trimmed) return true;
  if (LOCALHOST_URL_ONLY_PATTERN.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  return lower.startsWith("<!doctype html") || lower.startsWith("<html");
}

async function callLocalModel(prompt: string) {
  const baseUrl = process.env.LOCAL_LLM_URL || DEFAULT_LLM_URL;
  const model = process.env.LOCAL_LLM_MODEL || DEFAULT_LLM_MODEL;
  const url = `${baseUrl.replace(/\/$/, "")}/api/chat`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a data-aware posture and wellness assistant. Return exactly one practical weekly recommendation focused on one desk habit.",
          },
          { role: "user", content: prompt },
        ],
        stream: false,
        options: {
          num_predict: 160,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Local LLM responded with status ${response.status}`);
    }

    const data = (await response.json()) as {
      message?: { content?: unknown };
    };

    const content = data?.message?.content;
    if (typeof content === "string" && !isInvalidModelContent(content)) {
      return content.trim();
    }

    throw new Error("Invalid model payload");
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  const session = await getSession();
  if (!session) return new Response("Sign in required", { status: 401 });
  const userId = session.email;

  try {
    const [history, existing] = await Promise.all([
      getUserHistory(userId, Math.floor((Date.now() - WEEK_MS) / 1000)),
      getLatestCoachWeeklyRecommendation(userId),
    ]);

    if (!history.length) {
      return Response.json({
        ok: true,
        userId,
        hasData: false,
        updated: false,
        recommendation:
          "No monitoring data in the past seven days. Start a session to receive a weekly recommendation.",
        generatedAt: null,
      });
    }

    const latestHistoryDate = getLatestHistoryDate(history);
    const metrics = summarize(history);
    const prompt = [
      `Last seven days of monitored posture: ${JSON.stringify(metrics)}`,
      "The two issues can overlap. Give one short, practical desk habit for the more frequent issue. If neither occurred, suggest a maintenance habit.",
    ].join("\n");

    const model = process.env.LOCAL_LLM_MODEL || DEFAULT_LLM_MODEL;
    const advice = await weeklyAdvice(existing, model, () => callLocalModel(prompt), fallbackTip(metrics));
    let generatedAt = advice.source === "cached" ? existing?.generated_at : null;
    if (advice.source === "generated") {
      const saved = await upsertCoachWeeklyRecommendation({
        userId,
        recommendation: advice.text,
        model: weeklyKey(model),
        sourceLatestDataAt: latestHistoryDate,
      });
      if (!saved) throw new Error("Could not store weekly advice");
      generatedAt = saved.generated_at;
    }

    return Response.json({
      ok: true,
      userId,
      hasData: true,
      updated: advice.source === "generated",
      usedFallback: advice.source === "fallback",
      recommendation: advice.text,
      generatedAt,
    });
  } catch (error) {
    console.error("Coach weekly recommendation failed:", error);
    return Response.json(
      {
        ok: false,
        userId,
        hasData: false,
        updated: false,
        recommendation:
          "Unable to load weekly recommendation right now. Please try again shortly.",
        generatedAt: null,
      },
      { status: 503 }
    );
  }
}
