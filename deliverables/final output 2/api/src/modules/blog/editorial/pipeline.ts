import { holdRowLock, SimulatedEditorialRow, yieldToConcurrentReviewers } from './row';
import {
  P95_TARGET_MS,
  nextStatus,
  type ArchitectureReport,
  type AttemptResult,
  type EditorialDecision,
  type EditorialStore,
  type TransitionArchitecture,
} from './types';

export { P95_TARGET_MS };
export const WINNING_TRANSITION = 'optimistic-cas' as const;

export interface DecisionOutcome extends AttemptResult {
  version?: number;
  status?: ReturnType<typeof nextStatus>;
}

function elapsed(start: number): number {
  return performance.now() - start;
}

/**
 * Unlocked read, then a plain status write. Both reviewers can observe
 * IN_REVIEW and both commit. This is the 40001 / lost-update failure.
 */
export async function applyLostUpdate(
  row: SimulatedEditorialRow,
  reviewerId: string,
  decision: EditorialDecision,
): Promise<DecisionOutcome> {
  const start = performance.now();
  const snap = await row.read(row.id);
  await yieldToConcurrentReviewers();
  if (!snap || snap.status !== 'IN_REVIEW') {
    return { reviewerId, applied: false, latencyMs: elapsed(start), lockWaitMs: 0, outcome: 'illegal' };
  }
  row.writeUnconditional(reviewerId, decision, nextStatus(decision));
  return {
    reviewerId,
    applied: true,
    latencyMs: elapsed(start),
    lockWaitMs: 0,
    outcome: 'applied',
    version: row.version,
    status: nextStatus(decision),
  };
}

/**
 * Candidate that matches the lock-timeout trace: FOR UPDATE is held while
 * audit and notification work runs, so reviewers queue on the row.
 */
export async function applyPessimisticRowLock(
  row: SimulatedEditorialRow,
  reviewerId: string,
  decision: EditorialDecision,
  holdMs: number,
): Promise<DecisionOutcome> {
  const start = performance.now();
  const lockWaitMs = await row.lock();
  try {
    await holdRowLock(holdMs);
    const snap = await row.read(row.id);
    if (!snap || snap.status !== 'IN_REVIEW') {
      return { reviewerId, applied: false, latencyMs: elapsed(start), lockWaitMs, outcome: 'illegal' };
    }
    row.writeUnconditional(reviewerId, decision, nextStatus(decision));
    return {
      reviewerId,
      applied: true,
      latencyMs: elapsed(start),
      lockWaitMs,
      outcome: 'applied',
      version: row.version,
      status: nextStatus(decision),
    };
  } finally {
    row.unlock();
  }
}

/**
 * Winning pipeline. The status check is advisory; the write is a single
 * compare-and-swap on (id, version, status). Side effects stay outside the
 * database critical section, so a losing reviewer returns without waiting
 * on a row lock.
 */
export async function applyOptimisticDecision(
  store: EditorialStore & { id?: string },
  postId: string,
  reviewerId: string,
  decision: EditorialDecision,
  options?: { interleave?: boolean },
): Promise<DecisionOutcome> {
  const start = performance.now();
  const snap = await store.read(postId);
  if (options?.interleave) await yieldToConcurrentReviewers();
  if (!snap) {
    return { reviewerId, applied: false, latencyMs: elapsed(start), lockWaitMs: 0, outcome: 'missing' };
  }
  if (snap.status !== 'IN_REVIEW') {
    return { reviewerId, applied: false, latencyMs: elapsed(start), lockWaitMs: 0, outcome: 'illegal' };
  }
  const status = nextStatus(decision);
  const ok = await store.compareAndSwap(postId, snap.version, 'IN_REVIEW', status);
  if (!ok) {
    return { reviewerId, applied: false, latencyMs: elapsed(start), lockWaitMs: 0, outcome: 'conflict' };
  }
  return {
    reviewerId,
    applied: true,
    latencyMs: elapsed(start),
    lockWaitMs: 0,
    outcome: 'applied',
    version: snap.version + 1,
    status,
  };
}

export function percentile(samples: number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

export function reportArchitecture(name: TransitionArchitecture, attempts: AttemptResult[]): ArchitectureReport {
  const p95Ms = percentile(attempts.map((attempt) => attempt.latencyMs), 95);
  const applied = attempts.filter((attempt) => attempt.applied).length;
  return {
    name,
    attempts,
    applied,
    p95Ms,
    raceFree: applied === 1,
    meetsP95: p95Ms < P95_TARGET_MS,
  };
}

export function selectWinner(reports: ArchitectureReport[]): typeof WINNING_TRANSITION {
  const viable = reports.filter((report) => report.raceFree && report.meetsP95);
  if (viable.length !== 1 || viable[0].name !== WINNING_TRANSITION) {
    const summary = reports
      .map((report) => `${report.name}: p95=${report.p95Ms.toFixed(2)}ms applied=${report.applied}`)
      .join('; ');
    throw new Error(`optimistic CAS must be the only race-free architecture under ${P95_TARGET_MS}ms p95 (${summary})`);
  }
  return WINNING_TRANSITION;
}

export function reviewerDecisions(count: number): Array<{ reviewerId: string; decision: EditorialDecision }> {
  return Array.from({ length: count }, (_, index) => ({
    reviewerId: `reviewer-${index + 1}`,
    decision: index % 2 === 0 ? 'approve' : 'reject',
  }));
}
