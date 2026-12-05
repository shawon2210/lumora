import type { EditorialDecision, EditorialSnapshot, EditorialStatus } from './types';

/**
 * Single-post stand-in for a PostgreSQL row.
 * `lock` models `SELECT ... FOR UPDATE`: callers queue, and the holder keeps
 * the row until `unlock`. `compareAndSwap` is one atomic update.
 * `writeUnconditional` is the unlocked read-modify-write that lost updates.
 */
export class SimulatedEditorialRow {
  version = 0;
  decisions: Array<{ reviewerId: string; decision: EditorialDecision; status: EditorialStatus }> = [];
  private locked = false;
  private waiters: Array<() => void> = [];

  constructor(
    readonly id: string,
    public status: EditorialStatus = 'IN_REVIEW',
  ) {}

  snapshot(): EditorialSnapshot {
    return { id: this.id, status: this.status, version: this.version };
  }

  async read(id: string): Promise<EditorialSnapshot | null> {
    if (id !== this.id) return null;
    return this.snapshot();
  }

  async lock(): Promise<number> {
    const start = performance.now();
    if (this.locked) {
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
      });
    }
    if (this.locked) {
      throw new Error('row lock was released to more than one reviewer');
    }
    this.locked = true;
    return performance.now() - start;
  }

  unlock(): void {
    this.locked = false;
    const next = this.waiters.shift();
    next?.();
  }

  writeUnconditional(reviewerId: string, decision: EditorialDecision, status: EditorialStatus): void {
    this.status = status;
    this.version += 1;
    this.decisions.push({ reviewerId, decision, status });
  }

  async compareAndSwap(
    id: string,
    expectedVersion: number,
    from: EditorialStatus,
    to: EditorialStatus,
    reviewerId?: string,
    decision?: EditorialDecision,
  ): Promise<boolean> {
    if (id !== this.id) return false;
    if (this.version !== expectedVersion || this.status !== from) return false;
    this.status = to;
    this.version += 1;
    if (reviewerId && decision) {
      this.decisions.push({ reviewerId, decision, status: to });
    }
    return true;
  }
}

export function yieldToConcurrentReviewers(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

export function holdRowLock(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
