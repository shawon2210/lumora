import { prisma } from '@lumora/database';
import type { BlogPostStatus, Prisma } from '@prisma/client';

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
   * The `updateMany` guard (`version = expectedVersion` + status still in the
   * allowed source set) is the concurrency authority: when two reviewers race,
   * only one UPDATE matches. The loser observes `count === 0` and the API
   * surfaces a 409. Audit + review rows are written in the same transaction as
   * the status change, so a decision can never be partially recorded.
   */
  async applyTransition(input: ApplyTransitionInput) {
    return prisma.$transaction(async (tx) => {
      const before = await tx.blogPost.findUnique({
        where: { id: input.postId },
        select: { status: true, version: true },
      });
      if (!before) return null;
      if (before.version !== input.expectedVersion) return null;
      if (!input.fromStatuses.includes(before.status)) return null;

      const updated = await tx.blogPost.updateMany({
        where: {
          id: input.postId,
          version: input.expectedVersion,
          status: { in: input.fromStatuses },
        },
        data: {
          status: input.toStatus,
          version: { increment: 1 },
          ...(input.toStatus === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
        },
      });
      if (updated.count === 0) return null;

      const review = await tx.editorialReview.create({
        data: {
          postId: input.postId,
          reviewerId: input.reviewerId,
          action: input.action,
          fromStatus: before.status,
          toStatus: input.toStatus,
          note: input.note ?? null,
          version: before.version + 1,
        },
        include: reviewInclude,
      });

      await tx.auditLog.create({
        data: {
          userId: input.reviewerId,
          action: `BLOG_${input.action.toUpperCase()}`,
          entity: 'BlogPost',
          entityId: input.postId,
          metadata: {
            action: input.action,
            fromStatus: before.status,
            toStatus: input.toStatus,
            version: before.version + 1,
          },
        },
      });

      const post = await tx.blogPost.findUnique({
        where: { id: input.postId },
        select: postSelect,
      });

      return { post, review };
    });
  }

  listReviews(postId: string) {
    return prisma.editorialReview.findMany({
      where: { postId },
      include: reviewInclude,
      orderBy: { createdAt: 'desc' },
    });
  }
}

export const editorialRepository = new EditorialRepository();
