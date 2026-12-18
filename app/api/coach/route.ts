import { getSession } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { conversation } from "./conversation";
import { WEEK_MS } from "./metrics";
import { getUserHistory, getCoachChatHistory, saveCoachChatMessage } from "@/lib/db";

export const runtime = "nodejs";

type CoachRequestBody = {
  question?: string;
};

const DEFAULT_LLM_URL = "http://127.0.0.1:11434";
const DEFAULT_LLM_MODEL = "llama3.2";
const LOCALHOST_URL_ONLY_PATTERN =
  /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/?$/i;

function isInvalidModelContent(content: string) {
  const trimmed = content.trim();
  if (!trimmed) return true;
  if (LOCALHOST_URL_ONLY_PATTERN.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  return lower.startsWith("<!doctype html") || lower.startsWith("<html");
}

function buildFallback(question: string): string {
  return [
    "I can answer general questions, but the local model is currently unavailable.",
    "",
    `Your question: ${question}`,
    "",
    "Try again in a few seconds. If this keeps happening, verify Ollama is running and reachable.",
  ].join("\n");
}

async function callLocalModel(messages: ReturnType<typeof conversation>) {
  const baseUrl = process.env.LOCAL_LLM_URL || DEFAULT_LLM_URL;
  const model = process.env.LOCAL_LLM_MODEL || DEFAULT_LLM_MODEL;
  const url = `${baseUrl.replace(/\/$/, "")}/api/chat`;

  const body = {
    model,
    messages,
    stream: false,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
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

  throw new Error("Invalid content from local LLM");
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return new Response("Sign in required", { status: 401 });
  const body: CoachRequestBody = (await req.json().catch(() => ({}))) ?? {};
  const { question } = body;

  if (typeof question !== "string" || !question.trim()) {
    return new Response("Missing 'question' in request body.", { status: 400 });
  }

  const userMessage = question.trim();
  const userId = session.email;

  const [chat, observations] = await Promise.all([
    getCoachChatHistory({ userId, limit: 12 }),
    getUserHistory(userId, Math.floor((Date.now() - WEEK_MS) / 1000)),
  ]);
  let aiText: string | undefined;
  try {
    aiText = await callLocalModel(conversation(userMessage, chat, observations));
  } catch (error) {
    console.error("Coach local model call failed:", error);
    aiText = undefined;
  }

  const result = aiText ?? buildFallback(userMessage);
  const usedFallback = !aiText;

  const saved = await saveCoachChatMessage({
    userId,
    question: userMessage,
    answer: result,
    model: process.env.LOCAL_LLM_MODEL || DEFAULT_LLM_MODEL,
    usedFallback,
  });

  if (!saved) return new Response("Unable to save conversation", { status: 503 });

  return new Response(result, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET() {
  return Response.json({ message: "Use POST" });
}
