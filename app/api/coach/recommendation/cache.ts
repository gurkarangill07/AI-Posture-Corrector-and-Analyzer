import type { CoachWeeklyRecommendationRow } from "@/lib/db";
import { WEEK_MS } from "../metrics";

// Legacy rows stored both generic advice and model answers under the same model.
// A versioned key prevents serving that ambiguous content after upgrading.
export function weeklyKey(model: string) {
  return `weekly-v2/${model}`.slice(0, 100);
}

export async function weeklyAdvice(
  existing: CoachWeeklyRecommendationRow | null, model: string,
  generate: () => Promise<string>, fallback: string, now = Date.now()
) {
  if (existing?.model === weeklyKey(model) && existing.generated_at) {
    const age = now - new Date(existing.generated_at).getTime();
    if (age >= 0 && age < WEEK_MS) {
      return { source: 'cached', text: existing.recommendation } as const;
    }
  }
  try {
    return { source: 'generated', text: await generate() } as const;
  } catch {
    // Do not write generic advice. The next request must retry the model.
    return { source: 'fallback', text: fallback } as const;
  }
}
