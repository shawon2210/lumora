import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { prisma } from '@lumora/database';
import { performance } from 'node:perf_hooks';

const REVIEWER_COUNT = 8;
const ROUNDS = 10;
const WARMUP_ROUNDS = 2;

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
return { reviewers, post };
}

async function baselineApprove(postId: string, reviewerId: string): Promise<Decision> {
const started = performance.now();
const post = await prisma.blogPost.findUnique({
where: { id: postId },
select: { status: true },
});
if (post?.status !== 'DRAFT') {
return { applied: false, ms: performance.now() - started };
}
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

beforeAll(async () => {
await prisma.$connect();
});

beforeEach(async () => {
await prisma.auditLog.deleteMany();
await prisma.notification.deleteMany();
await prisma.blogPost.deleteMany();
await prisma.user.deleteMany();
});

afterAll(async () => {
await prisma.$disconnect();
});

describe('editorial approval — race reproduction', () => {
it('baseline unlocked read-modify-write applies more than one decision', async () => {
for (let w = 0; w < WARMUP_ROUNDS; w += 1) {
const { reviewers, post } = await seedPost();
await Promise.all(reviewers.map((r) => baselineApprove(post.id, r.id)));
}

const winners: number[] = [];
const samples: number[] = [];

for (let r = 0; r < ROUNDS; r += 1) {
const { reviewers, post } = await seedPost();
const decisions = await Promise.all(
reviewers.map((rev) => baselineApprove(post.id, rev.id)),
);
winners.push(decisions.filter((d) => d.applied).length);
samples.push(...decisions.map((d) => d.ms));
}

const totalApplied = winners.reduce((a, b) => a + b, 0);
const maxWinners = Math.max(...winners);
console.log(
`[baseline] winners/round: ${winners.join(', ')} | p95=${round(p95(samples))}ms`,
);

expect(totalApplied).toBeGreaterThan(winners.length);
expect(maxWinners).toBeGreaterThan(1);
}, 60_000);
});