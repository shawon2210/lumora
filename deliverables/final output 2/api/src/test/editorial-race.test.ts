import { describe, expect, it } from 'vitest';
import trace from '../modules/blog/editorial/approval-contention.trace.json';
import { applyLostUpdate, reviewerDecisions } from '../modules/blog/editorial/pipeline';
import { SimulatedEditorialRow } from '../modules/blog/editorial/row';

describe('editorial approval traces', () => {
  it('records a lost status write and a FOR UPDATE lock timeout', () => {
    const codes = trace.events.map((event) => event.code);
    expect(trace.p95TargetMs).toBe(50);
    expect(codes).toContain('40001');
    expect(codes).toContain('55P03');
    expect(trace.events.some((event) => 'lockMode' in event && event.lockMode === 'FOR UPDATE')).toBe(true);
    expect(trace.events.some((event) => event.symptom.includes('both reviewers committed'))).toBe(true);
  });

  it('reproduces two reviewers both committing a decision', async () => {
    const row = new SimulatedEditorialRow('post-race');
    const reviewers = reviewerDecisions(2);

    const results = await Promise.all(
      reviewers.map((reviewer) => applyLostUpdate(row, reviewer.reviewerId, reviewer.decision)),
    );

    expect(results.filter((result) => result.applied)).toHaveLength(2);
    expect(row.decisions).toHaveLength(2);
    expect(new Set(row.decisions.map((decision) => decision.status)).size).toBe(2);
  });
});
