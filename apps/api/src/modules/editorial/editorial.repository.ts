import { prisma } from '@lumora/database';
import { Prisma } from '@prisma/client';
import type { BlogPostStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';

export interface ApplyTransitionInput {
  postId: string;
  reviewerId: string;
  action: string;
  expectedVersion: number;
  fromStatuses: BlogPostStatus[];
  toStatus: BlogPostStatus;
  note?: string;
}

const postSelect = {
  id: true,
  title: true,
  slug: true,
  status: true,
  version: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.BlogPostSelect;

const reviewInclude = {
  reviewer: { select: { id: true, name: true, avatar: true, role: true } },
} satisfies Prisma.EditorialReviewInclude;

type TransitionRow = {
  id: string;
  title: string;
  slug: string;
  status: BlogPostStatus;
  version: number;
  publishedAt: Date | null;
  updatedAt: Date;
  fromStatus: BlogPostStatus;
  reviewId: string;
};

export class EditorialRepository {
  findPostState(postId: string) {
    return prisma.blogPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        authorId: true,
        status: true,
        version: true,
        title: true,
        publishedAt: true,
      },
    });
  }

  /**
   * Atomic optimistic transition.
   *
   * One statement performs the compare-and-swap, the editorial review insert
   * and the audit insert. The `version = expectedVersion` guard (plus the
   * allowed source statuses) is the concurrency authority: when two reviewers
   * race, only one UPDATE matches. The loser observes an empty result set and
   * the API surfaces a 409.
   *
   * Keeping everything in a single round trip matters for latency: the row
   * lock is held only for the duration of that one statement. `SKIP LOCKED`
   * means reviewers that arrive while a decision is in flight fail fast
   * instead of queueing behind the winner's row lock; they receive a 409 and
   * can reload, while exactly one decision is still applied.
   */
  async applyTransition(input: ApplyTransitionInput) {
    const rows = await prisma.$queryRaw<TransitionRow[]>`
      WITH target AS (
        SELECT id, status
        FROM "BlogPost"
        WHERE id = ${input.postId}
          AND version = ${input.expectedVersion}
          AND status::text IN (${Prisma.join(input.fromStatuses)})
        FOR UPDATE SKIP LOCKED
      ), updated AS (
        UPDATE "BlogPost" AS p
        SET status = ${input.toStatus}::"BlogPostStatus",
            version = p.version + 1,
            "updatedAt" = NOW(),
            "publishedAt" = CASE
              WHEN ${input.toStatus} = 'PUBLISHED' THEN NOW()
              ELSE p."publishedAt"
            END
        FROM target t
        WHERE p.id = t.id
        RETURNING
          p.id,
          p.title,
          p.slug,
          p.status,
          p.version,
          p."publishedAt",
          p."updatedAt",
          t.status AS "fromStatus"
      ), review AS (
        INSERT INTO "EditorialReview"
          (id, "postId", "reviewerId", action, "fromStatus", "toStatus", note, version, "createdAt")
        SELECT
          ${randomUUID()},
          u.id,
          ${input.reviewerId},
          ${input.action},
          u."fromStatus",
          u.status,
          ${input.note ?? null},
          u.version,
          NOW()
        FROM updated u
        RETURNING id
      ), audit AS (
        INSERT INTO "AuditLog"
          (id, "userId", action, entity, "entityId", metadata, "createdAt")
        SELECT
          ${randomUUID()},
          ${input.reviewerId},
          ${`BLOG_${input.action.toUpperCase()}`},
          'BlogPost',
          u.id,
          jsonb_build_object(
            'action', ${input.action},
            'fromStatus', u."fromStatus",
            'toStatus', u.status,
            'version', u.version,
            'model', 'optimistic'
          ),
          NOW()
        FROM updated u
        RETURNING id
      )
      SELECT
        u.id,
        u.title,
        u.slug,
        u.status,
        u.version,
        u."publishedAt",
        u."updatedAt",
        u."fromStatus",
        (SELECT id FROM review) AS "reviewId"
      FROM updated u
    `;

    const row = rows[0];
    if (!row) return null;

    const [post, review] = await Promise.all([
      prisma.blogPost.findUniqueOrThrow({
        where: { id: row.id },
        select: postSelect,
      }),
      prisma.editorialReview.findUniqueOrThrow({
        where: { id: row.reviewId },
        include: reviewInclude,
      }),
    ]);

    return { post, review };
  }

  listReviews(postId: string) {
    return prisma.editorialReview.findMany({
      where: { postId },
      include: reviewInclude,
      orderBy: [{ createdAt: 'desc' }, { version: 'desc' }],
    });
  }
}

export const editorialRepository = new EditorialRepository();
