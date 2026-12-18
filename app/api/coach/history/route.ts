import { getSession } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { getCoachChatHistory } from "@/lib/db";

export const runtime = "nodejs";

function normalizeLimit(req: NextRequest) {
  const raw = Number(req.nextUrl.searchParams.get("limit") ?? 30);
  if (!Number.isFinite(raw)) return 30;
  return Math.max(1, Math.min(100, Math.floor(raw)));
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return new Response("Sign in required", { status: 401 });
    const userId = session.email;
    const limit = normalizeLimit(req);
    const history = await getCoachChatHistory({ userId, limit });

    return Response.json({
      ok: true,
      userId,
      count: history.length,
      messages: history.map((row) => ({
        id: row.id,
        question: row.question,
        answer: row.answer,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error("Coach history endpoint failed:", error);
    return Response.json(
      {
        ok: false,
        count: 0,
        messages: [],
      },
      { status: 503 }
    );
  }
}
