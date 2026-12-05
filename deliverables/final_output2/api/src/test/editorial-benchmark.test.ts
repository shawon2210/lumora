import { describe, expect, it } from 'vitest';
import {
  applyOptimisticDecision,
  applyPessimisticRowLock,
  reportArchitecture,
  reviewerDecisions,
  selectWinner,
  WINNING_TRANSITION,
} from '../modules/blog/editorial/pipeline';
import { SimulatedEditorialRow } from '../modules/blog/editorial/row';
import type { EditorialDecision, EditorialStore } from '../modules/blog/editorial/types';

const REVIEWERS = 8;
const ROW_LOCK_HOLD_MS = 20;

function optimisticStore(
  row: SimulatedEditorialRow,
  reviewerId: string,
  decision: EditorialDecision,
): EditorialStore {
  return {
    read: (id) => row.read(id),
    compareAndSwap: (id, expectedVersion, from, to) =>
      row.compareAndSwap(id, expectedVersion, from, to, reviewerId, decision),
  };
}

describe('editorial concurrency benchmark', () => {
  it('keeps optimistic CAS because the row lock misses the 50ms p95 target', async () => {
    const reviewers = reviewerDecisions(REVIEWERS);

    const lockedRow = new SimulatedEditorialRow('post-lock');
    const pessimisticAttempts = await Promise.all(
      reviewers.map((reviewer) =>
        applyPessimisticRowLock(lockedRow, reviewer.reviewerId, reviewer.decision, ROW_LOCK_HOLD_MS),
      ),
    );
    const pessimistic = reportArchitecture('pessimistic-row-lock', pessimisticAttempts);

    const casRow = new SimulatedEditorialRow('post-cas');
    const optimisticAttempts = await Promise.all(
      reviewers.map((reviewer) =>
        applyOptimisticDecision(
          optimisticStore(casRow, reviewer.reviewerId, reviewer.decision),
          casRow.id,
          reviewer.reviewerId,
          reviewer.decision,
          { interleave: true },
        ),
      ),
    );
    const optimistic = reportArchitecture('optimistic-cas', optimisticAttempts);

    expect(pessimistic.raceFree).toBe(true);
    expect(pessimistic.applied).toBe(1);
    expect(pessimistic.meetsP95).toBe(false);
    expect(pessimistic.p95Ms).toBeGreaterThanOrEqual(50);
    expect(pessimisticAttempts.some((attempt) => attempt.lockWaitMs > 0)).toBe(true);

    expect(optimistic.raceFree).toBe(true);
    expect(optimistic.applied).toBe(1);
    expect(optimistic.meetsP95).toBe(true);
    expect(optimistic.p95Ms).toBeLessThan(50);
    expect(casRow.decisions).toHaveLength(1);
    expect(casRow.status).toBe('PUBLISHED');
    expect(optimisticAttempts.filter((attempt) => attempt.outcome === 'conflict')).toHaveLength(REVIEWERS - 1);

    expect(selectWinner([pessimistic, optimistic])).toBe(WINNING_TRANSITION);
    expect(WINNING_TRANSITION).toBe('optimistic-cas');
  });
});
