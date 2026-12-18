import type { Observation } from './observations';

// Individual keys prevent two tabs overwriting each other's pending writes.
// Duplicate sends use the same event UUID and are safe at the database boundary.
export class PendingSamples {
  private prefix: string;
  private busy = false;
  private retryAt = 0;
  private failures = 0;
  private memory = new Map<string, string>();
  constructor(
    private email: string,
    private status: (message: string) => void,
  ) {
    this.prefix = 'sauron:sample:' + encodeURIComponent(email) + ':';
  }
  add(o: Observation) {
    const key = this.prefix + o.eventId;
    const body = JSON.stringify(o);
    try {
      localStorage.setItem(key, body);
    } catch {
      this.memory.set(key, body);
      this.status(
        'Storage full or unavailable. Keep this page open until synced.',
      );
    }
    void this.send();
  }
  async send(force = false) {
    if (this.busy || (!force && Date.now() < this.retryAt)) return;
    this.busy = true;
    let rejected = 0;
    try {
      const pending = new Map(this.memory);
      try {
        for (const key of Object.keys(localStorage)) {
          if (!key.startsWith(this.prefix)) continue;
          const body = localStorage.getItem(key);
          if (body) pending.set(key, body);
        }
      } catch {
        /* The in-memory queue can still submit observations. */
      }
      for (const [key, body] of pending) {
        const res = await fetch('/api/events', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Monitor-Email': this.email,
          },
          body,
          signal: AbortSignal.timeout(12000),
        });
        if ([400, 409, 422].includes(res.status)) {
          // Retain for manual action. Do not prevent syncing subsequent valid intervals.
          rejected++;
          continue;
        }
        if (!res.ok || (await res.json()).ok !== true)
          throw new Error('Unacknowledged');
        if (!this.memory.delete(key)) localStorage.removeItem(key);
      }
      this.failures = 0;
      this.retryAt = 0;
      this.status(
        rejected
          ? rejected +
              ' sample(s) were rejected. Check the clock and close any second monitor tab.'
          : '',
      );
    } catch {
      this.retryAt = Date.now() + Math.min(60000, 2000 * 2 ** this.failures++);
      this.status(
        this.memory.size
          ? 'Sync failed. Keep this page open to retry.'
          : 'Samples saved on this device. Retrying sync while Monitor is open.',
      );
    } finally {
      this.busy = false;
    }
  }
}
