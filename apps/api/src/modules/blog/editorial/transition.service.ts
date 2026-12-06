import { prisma } from '@lumora/database';
import { getRedis } from '@/config/redis';
import { config } from '@/config/env';
import {
  EditorialStatus,
  EditorialDecision,
  UserRole,
  EDITORIAL_TRANSITIONS,
} from '@lumora/shared';
import type { EditorialTransition } from '@lumora/shared';
import { NotFoundError, ForbiddenError, ConflictError } from '@/utils/errors';
import { logger } from '@/utils/logger';
import {
  notifyPostApproved,
  notifyPostChangesRequested,
  notifyPostRejected,
  type EditorialEmailOptions,
} from '@/utils/email';

const EDITORIAL_CACHE_PREFIX = 'lumora:post:';

function cacheKey(id: string): string {
  return `${EDITORIAL_CACHE_PREFIX}${id}`;
}

async function invalidatePostCache(id: string): Promise<void> {
  try {
    const client = await getRedis();
    await client.del(cacheKey(id));
    logger.debug(`Invalidated Redis cache for post ${id}`);
  } catch {
    // Redis is optional; never fail a transition because cache is unavailable
  }
}

function toPrismaDecision(decision: EditorialDecision): 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT' {
  return decision as 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
}

function toPrismaStatus(
  status: EditorialStatus,
): 'DRAFT' | 'IN_REVIEW' | 'REQUEST_CHANGES' | 'PUBLISHED' | 'ARCHIVED' {
  return status as 'DRAFT' | 'IN_REVIEW' | 'REQUEST_CHANGES' | 'PUBLISHED' | 'ARCHIVED';
}

function toPrismaSeverity(action: EditorialDecision): 'INFO' | 'WARNING' | 'ERROR' {
  switch (action) {
    case EditorialDecision.APPROVE:
      return 'INFO';
    case EditorialDecision.REQUEST_CHANGES:
      return 'WARNING';
    case EditorialDecision.REJECT:
      return 'ERROR';
    default:
      return 'INFO';
  }
}

export interface TransitionResult {
  postId: string;
  fromStatus: EditorialStatus;
  toStatus: EditorialStatus;
  decision: EditorialDecision;
  version: number;
}

export async function executeEditorialTransition(
  postId: string,
  userId: string,
  role: UserRole,
  decision: EditorialDecision,
  reason?: string,
  targetStatus?: EditorialStatus,
): Promise<TransitionResult> {
  let notification: EditorialEmailOptions | undefined;

  const result = await prisma.$transaction(async (tx) => {
    const post = await tx.blogPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        status: true,
        version: true,
        authorId: true,
        title: true,
        slug: true,
        publishedAt: true,
        author: { select: { email: true, name: true } },
      },
    });

    if (!post) {
      throw new NotFoundError('Blog post');
    }

    const fromStatus = post.status as EditorialStatus;

    // Resolve the target status from the authoritative transition graph so the
    // same action (e.g. APPROVE) can mean "submit for review" from DRAFT and
    // "publish" from IN_REVIEW. Callers may pin the intended target.
    const transition = EDITORIAL_TRANSITIONS.find(
      (t) =>
        t.from === fromStatus &&
        t.action === decision &&
        t.roles.includes(role) &&
        (!targetStatus || t.to === targetStatus),
    );

    if (!transition) {
      throw new ForbiddenError(
        `Role ${role} is not allowed to transition a post from ${fromStatus} to ${
          targetStatus ?? decision
        }`,
      );
    }

    const toStatus = transition.to;
    const expectedVersion = post.version;

    const updated = await tx.blogPost.updateMany({
      where: {
        id: postId,
        version: expectedVersion,
        status: fromStatus,
      },
      data: {
        status: toPrismaStatus(toStatus),
        version: { increment: 1 },
        ...(toPrismaStatus(toStatus) === 'PUBLISHED' && !post.publishedAt
          ? { publishedAt: new Date() }
          : {}),
        ...(toPrismaStatus(toStatus) !== 'PUBLISHED' ? { publishedAt: null } : {}),
        reviewedAt: new Date(),
        reviewedById: userId,
        reviewReason: reason ?? null,
      },
    });

    if (updated.count !== 1) {
      throw new ConflictError(
        'Post was modified concurrently. Please refresh and try again.',
      );
    }

    await tx.editorialReview.create({
      data: {
        blogPostId: postId,
        reviewerId: userId,
        decision: toPrismaDecision(decision),
        reason: reason ?? null,
        fromStatus: toPrismaStatus(fromStatus),
        toStatus: toPrismaStatus(toStatus),
      },
    });

    await tx.auditLog.create({
      data: {
        userId,
        action: `EDITORIAL_${decision}`,
        entity: 'BlogPost',
        entityId: postId,
        severity: toPrismaSeverity(decision),
        metadata: {
          fromStatus,
          toStatus,
          decision,
          reason: reason ?? null,
          version: expectedVersion + 1,
          authorId: post.authorId,
        },
        ip: null,
        userAgent: null,
      },
    });

    if (post.author?.email) {
      notification = {
        to: post.author.email,
        authorName: post.author.name,
        postTitle: post.title,
        postUrl: `${config.frontendUrl}/blog/${post.slug}`,
        reason,
      };
    }

    return {
      postId,
      fromStatus,
      toStatus,
      decision,
      version: expectedVersion + 1,
    };
  });

  await invalidatePostCache(postId);

  if (notification) {
    const notify =
      result.toStatus === EditorialStatus.PUBLISHED
        ? notifyPostApproved
        : result.toStatus === EditorialStatus.REQUEST_CHANGES
          ? notifyPostChangesRequested
          : result.toStatus === EditorialStatus.ARCHIVED
            ? notifyPostRejected
            : undefined;

    if (notify) {
      // Notifications are best-effort and must never roll back a committed transition.
      void notify(notification).catch((err) => {
        logger.warn('Failed to send editorial notification email', err);
      });
    }
  }

  return result;
}

export function availableTransitions(
  fromStatus: EditorialStatus,
  role: UserRole,
): EditorialTransition[] {
  return EDITORIAL_TRANSITIONS.filter((t) => t.from === fromStatus && t.roles.includes(role));
}
