'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/features/auth-provider';
import type { dailyStats } from '@/lib/stats';

type Stats = Awaited<ReturnType<typeof dailyStats>>;

export function useLiveStats() {
  const { userEmail } = useAuth();
  const [result, setResult] = useState<{
    owner: string;
    stats: Stats | null;
    error: string | null;
  }>();
  useEffect(() => {
    if (!userEmail) return;
    const controller = new AbortController();
    let timer: number;
    async function refresh(owner: string) {
      try {
        const response = await fetch('/api/stats/summary', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Stats unavailable');
        const stats: Stats = await response.json();
        if (!controller.signal.aborted) setResult({ owner, stats, error: null });
      } catch {
        if (!controller.signal.aborted)
          setResult((prev) => ({
            owner,
            stats: prev?.owner === owner ? prev.stats : null,
            error:
              prev?.owner === owner && prev.stats
                ? 'Refresh failed. Showing last saved values.'
                : 'Stats unavailable. Retrying.',
          }));
      }
      if (!controller.signal.aborted) timer = window.setTimeout(() => void refresh(owner), 15000);
    }
    void refresh(userEmail);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [userEmail]);

  return result?.owner === userEmail ? result : undefined;
}
