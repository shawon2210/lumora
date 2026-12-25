import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@lumora/database';
import { editorialService } from '@/modules/editorial/editorial.service';
import { ConflictError } from '@/utils/errors';

const REVIEWER_COUNT = 8;

function suffix() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function seedPost() {
  const id = suffix();
  const author = await prisma.user.create({
    data: { email: `author-${id}@test.local`, name: 'Author' },
  });
  const reviewers = await Promise.all(
    Array.from({ length: REVIEWER_COUNT }, (_, i) =>
      prisma.user.create({
        data: { email: `reviewer-${i}-${id}@test.local`, role: 'MODERATOR' },
      }),
    ),
  );
  const post = await prisma.blogPost.create({
    data: {
      title: 'Editorial transition',
      slug: `editorial-${id}`,
      authorId: author.id,
    },
  });
  return { author, reviewers, post };
}

async function cleanup(ids: { postId: string; userIds: string[] }) {
  await prisma.auditLog.deleteMany({ where: { entityId: ids.postId } });
  await prisma.editorialReview.deleteMany({ where: { postId: ids.postId } });
  await prisma.blogPost.deleteMany({ where: { id: ids.postId } });
  await prisma.user.deleteMany({ where: { id: { in: ids.userIds } } });
}

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('editorial transitions — production pipeline', () => {
  it('applies exactly one approval under concurrent reviewers and records one review + audit entry', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      const submitted = await editorialService.transition(post.id, author, {
        action: 'submit',
        version: post.version,
      });
      expect(submitted.post?.status).toBe('IN_REVIEW');
      expect(submitted.post?.version).toBe(1);

      const decisions = await Promise.allSettled(
        reviewers.map((reviewer) =>
          editorialService.transition(post.id, reviewer, {
            action: 'approve',
            version: 1,
          }),
        ),
      );

      const fulfilled = decisions.filter((d) => d.status === 'fulfilled');
      const rejected = decisions.filter((d) => d.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(REVIEWER_COUNT - 1);
      for (const rejection of rejected) {
        const reason = (rejection as PromiseRejectedResult).reason;
        expect(reason).toBeInstanceOf(ConflictError);
        expect(reason.statusCode).toBe(409);
      }

      const stored = await prisma.blogPost.findUniqueOrThrow({ where: { id: post.id } });
      expect(stored.status).toBe('PUBLISHED');
      expect(stored.version).toBe(2);
      expect(stored.publishedAt).not.toBeNull();

      expect(await prisma.editorialReview.count({ where: { postId: post.id } })).toBe(2);
      expect(await prisma.auditLog.count({ where: { entityId: post.id } })).toBe(2);

      const history = await editorialService.history(post.id);
      expect(history.map((entry) => entry.action)).toEqual(['approve', 'submit']);
    } finally {
      await cleanup(ids);
    }
  });

  it('rejects a stale version with a 409', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await editorialService.transition(post.id, author, {
        action: 'submit',
        version: post.version,
      });

      await editorialService.transition(post.id, reviewers[0], {
        action: 'approve',
        version: 1,
      });

      await expect(
        editorialService.transition(post.id, reviewers[1], {
          action: 'request_changes',
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    } finally {
      await cleanup(ids);
    }
  });

  it('rejects an illegal transition (approve before submit)', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await expect(
        editorialService.transition(post.id, reviewers[0], {
          action: 'approve',
          version: post.version,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    } finally {
      await cleanup(ids);
    }
  });

  it('only lets the author (or an admin) submit a post for review', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await expect(
        editorialService.transition(post.id, reviewers[0], {
          action: 'submit',
          version: post.version,
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
    } finally {
      await cleanup(ids);
    }
  });
});
