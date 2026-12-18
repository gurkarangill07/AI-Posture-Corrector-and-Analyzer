import type { CoachChatHistoryRow, HistoryRow } from "@/lib/db";
import { summarize } from "./metrics";

export function conversation(
  question: string,
  chat: Pick<CoachChatHistoryRow,"question" | "answer" | "used_fallback">[],
  observations: HistoryRow[]
) {
  const context = observations.length
    ? `Monitored seconds for the last seven days (issues may overlap): ${JSON.stringify(summarize(observations))}.`
    : "There is no monitoring data for the last seven days.";
  const instruction = [
    "You are a helpful assistant. Answer directly. Use posture data only when relevant.",
    "Do not invent missing measurements or diagnose medical conditions.", context
  ].join(" ");
  const recent = chat.filter(turn => !turn.used_fallback).slice(-6);
  return [
    { role: "system", content: instruction },
    ...recent.flatMap(turn => [
      { role: "user", content: turn.question.slice(0, 800) },
      { role: "assistant", content: turn.answer.slice(0, 1200) },
    ]),
    { role: "user", content: question },
  ];
}
