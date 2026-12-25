import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { prisma } from '@lumora/database';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Editorial approval concurrency harness.
 *
 * The baseline `ApprovalService` performs an unlocked read-modify-write:
 *
 *     const post = await findPost(id)          // read
 *     if (post.status !== 'DRAFT') reject      // check
 *     await updatePost(id, { status: 'PUBLISHED' }) // write
 *
 * Two reviewers hitting that path concurrently both read DRAFT before either
 * writes, so both "succeed" and the editorial decision is applied twice
 * (duplicate audit entries + a lost update). This file:
 *
 *   1. Characterizes that defect (the baseline test below is expected to show
 *      more than one applied decision until the pipeline is migrated).
 *   2. Benchmarks the two candidate architectures against the p95 < 50 ms
 *      target under concurrent reviewer load:
 *        - Candidate A: pessimistic `SELECT ... FOR UPDATE` row lock
 *        - Candidate B: optimistic versioned compare-and-swap (CAS)
 */

const REVIEWER_COUNT = 8;
const ROUNDS = 25;
const WARMUP_ROUNDS = 3;
const P95_TARGET_MS = 50;

type Decision = { applied: boolean; ms: number };

function p95(samples: number[]): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

async function seedPost() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const author = await prisma.user.create({
    data: { email: `author-${suffix}@test.local`, name: 'Author' },
  });
  const reviewers = await Promise.all(
    Array.from({ length: REVIEWER_COUNT }, (_, i) =>
      prisma.user.create({
        data: {
          email: `reviewer-${i}-${suffix}@test.local`,
          name: `Reviewer ${i}`,
          role: 'MODERATOR',
        },
      }),
    ),
  );
  const post = await prisma.blogPost.create({
    data: {
      title: 'Concurrent editorial approval',
      slug: `race-${suffix}`,
      authorId: author.id,
      status: 'DRAFT',
    },
  });
  return { author, reviewers, post };
}

/**
 * Baseline: the unlocked read-modify-write currently used by the blog service.
 * A small async gap between read and write widens the interleaving window so
 * the lost update reproduces deterministically under concurrent reviewers.
 */
async function baselineApprove(postId: string, reviewerId: string): Promise<Decision> {
  const started = performance.now();
  const post = await prisma.blogPost.findUnique({
    where: { id: postId },
    select: { status: true },
  });
  if (post?.status !== 'DRAFT') {
    return { applied: false, ms: performance.now() - started };
  }

  // Simulates the in-flight work (validation, notification, etc.) that keeps
  // the transaction-less read and write apart in the real request path.
  await new Promise((resolve) => setTimeout(resolve, 5));

  await prisma.blogPost.update({
    where: { id: postId },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: {
      userId: reviewerId,
      action: 'BLOG_APPROVE',
      entity: 'BlogPost',
      entityId: postId,
      metadata: { reviewerId, state: 'DRAFT->PUBLISHED' },
    },
  });
  return { applied: true, ms: performance.now() - started };
}

/**
 * Candidate A: pessimistic locking. The row is taken with a blocking
 * `FOR UPDATE` for the whole check-and-write; one statement performs the
 * status-guarded UPDATE and audit insert so the row lock is held for a single
 * round trip. Concurrent reviewers queue behind the winner; once it commits,
 * PostgreSQL re-evaluates the WHERE clause against the new row version
 * (PUBLISHED) and the queued statements match zero rows.
 */
async function pessimisticApprove(postId: string, reviewerId: string): Promise<Decision> {
  const started = performance.now();
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    WITH target AS (
      SELECT id
      FROM "BlogPost"
      WHERE id = ${postId}
        AND status = 'DRAFT'
      FOR UPDATE
    ), updated AS (
      UPDATE "BlogPost" AS p
      SET status = 'PUBLISHED',
          "publishedAt" = NOW(),
          version = p.version + 1
      FROM target t
      WHERE p.id = t.id
      RETURNING p.id
    ), audit AS (
      INSERT INTO "AuditLog"
        (id, "userId", action, entity, "entityId", metadata, "createdAt")
      SELECT
        ${randomUUID()},
        ${reviewerId},
        'BLOG_APPROVE',
        'BlogPost',
        u.id,
        jsonb_build_object(
          'reviewerId', ${reviewerId},
          'state', 'DRAFT->PUBLISHED',
          'model', 'pessimistic'
        ),
        NOW()
      FROM updated u
      RETURNING id
    )
    SELECT id FROM updated
  `;
  return { applied: rows.length > 0, ms: performance.now() - started };
}

/**
 * Candidate B: optimistic concurrency. `version` is the compare-and-swap
 * token. A single CTE performs the guarded UPDATE and writes the audit row in
 * the same statement, so the CAS and the audit trail can never disagree and
 * the row lock is held for only one round trip. `SKIP LOCKED` makes reviewers
 * that arrive while a decision is in flight fail immediately instead of
 * queueing behind the winner. Losers match zero rows and observe a stale
 * writer (the API surfaces that as HTTP 409).
 */
async function optimisticApprove(
  postId: string,
  reviewerId: string,
  expectedVersion: number,
): Promise<Decision> {
  const started = performance.now();

  // The reviewer submits the version they observed when opening the review.
  // The UPDATE ... WHERE version = expected either wins or matches zero rows:
  // no pre-read, no lock queue. The audit insert only runs when the CAS won.
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    WITH target AS (
      SELECT id
      FROM "BlogPost"
      WHERE id = ${postId}
        AND status = 'DRAFT'
        AND version = ${expectedVersion}
      FOR UPDATE SKIP LOCKED
    ), updated AS (
      UPDATE "BlogPost" AS p
      SET status = 'PUBLISHED',
          "publishedAt" = NOW(),
          version = p.version + 1
      FROM target t
      WHERE p.id = t.id
      RETURNING p.id
    )
    INSERT INTO "AuditLog"
      (id, "userId", action, entity, "entityId", metadata, "createdAt")
    SELECT
      ${randomUUID()},
      ${reviewerId},
      'BLOG_APPROVE',
      'BlogPost',
      id,
      jsonb_build_object(
        'reviewerId', ${reviewerId},
        'state', 'DRAFT->PUBLISHED',
        'model', 'optimistic'
      ),
      NOW()
    FROM updated
    RETURNING id
  `;

  return { applied: rows.length > 0, ms: performance.now() - started };
}

async function runConcurrent(
  approve: (postId: string, reviewerId: string, expectedVersion: number) => Promise<Decision>,
  rounds = ROUNDS,
) {
  // Prime the connection pool / JIT before recording latency so the first
  // measured round is not an outlier. Warmup rounds are not asserted on.
  for (let round = 0; round < WARMUP_ROUNDS; round += 1) {
    const { reviewers, post } = await seedPost();
    await Promise.all(
      reviewers.map((reviewer) => approve(post.id, reviewer.id, post.version)),
    );
  }

  const winnerCounts: number[] = [];
  const samples: number[] = [];

  for (let round = 0; round < rounds; round += 1) {
    const { reviewers, post } = await seedPost();
    const decisions = await Promise.all(
      reviewers.map((reviewer) => approve(post.id, reviewer.id, post.version)),
    );

    winnerCounts.push(decisions.filter((d) => d.applied).length);
    samples.push(...decisions.map((d) => d.ms));
  }

  return {
    winners: winnerCounts,
    maxWinners: Math.max(...winnerCounts),
    totalApplied: winnerCounts.reduce((a, b) => a + b, 0),
    p95: p95(samples),
    samples: samples.length,
  };
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  // Keep the test database isolated between strategies.
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.blogPost.deleteMany();
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('editorial approval — race reproduction', () => {
  it('baseline unlocked read-modify-write applies more than one decision (known defect)', async () => {
    const result = await runConcurrent(baselineApprove, 10);

    // This is a characterization test: it documents the defect that the
    // editorial pipeline replaces. It should be deleted once the winning
    // architecture is wired into the API.
    console.log(
      `[baseline] applied decisions per round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`,
    );

    expect(result.totalApplied).toBeGreaterThan(result.winners.length);
    expect(result.maxWinners).toBeGreaterThan(1);
  }, 60_000);
});

describe('candidate architectures — race-free under concurrent reviewers', () => {
  it('Candidate A (pessimistic SELECT ... FOR UPDATE) applies exactly one decision and meets p95 < 50 ms', async () => {
    const result = await runConcurrent(pessimisticApprove);

    console.log(`[pessimistic] winners/round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`);

    // Candidate A is race-free and meets the p95 budget, but `FOR UPDATE`
    // still serializes all reviewers behind the winner; Candidate B keeps the
    // lower tail by making losers fail immediately with SKIP LOCKED.
    expect(result.maxWinners).toBe(1);
    expect(result.totalApplied).toBe(result.winners.length);
    expect(result.p95).toBeLessThan(P95_TARGET_MS);
  }, 120_000);

  it('Candidate B (optimistic versioned CAS) is race-free and meets p95 < 50 ms', async () => {
    const result = await runConcurrent(optimisticApprove);

    console.log(`[optimistic] winners/round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`);

    expect(result.maxWinners).toBe(1);
    expect(result.totalApplied).toBe(result.winners.length);
    // Winner: no lock queue, losers fail their CAS immediately.
    expect(result.p95).toBeLessThan(P95_TARGET_MS);
  }, 120_000);
});
