import { prisma } from '@lumora/database';
import { getRedis } from '@/config/redis';
import {
  EditorialStatus,
  EditorialDecision,
  UserRole,
  isEditorialTransitionAllowed,
  decisionToStatus,
  EDITORIAL_TRANSITIONS,
} from '@lumora/shared';
import { NotFoundError, ForbiddenError, ConflictError } from '@/utils/errors';
import { logger } from '@/utils/logger';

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

function toPrismaStatus(status: EditorialStatus): 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED' {
  return status as 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
}

function toPrismaSeverity(action: EditorialDecision): 'INFO' | 'WARNING' | 'ERROR' {
  switch (action) {
    case 'APPROVE': retimport { logger } from '@/utils/logger';

const EDITORIAL_CACHEase 'REJECT': return 'ERROR';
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
  decision: EditorialDecision  } catch {
    // Redis is optional; never fail> {
  const toStatus = decisionToStatus(decision);

  return prisma.$transaction(async (tx) => {
    const post = await tx.blogPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        status: true,
        version: true,
        authorId: true,
        title: true,
        publishedAt: true,
      },
    });

    if (!post) {
      throw new NotFoundError('Blog post');
    }

    const fromStatus = post.status as EditorialStatus;

    if (!isEditorialTransitionAllowed(fromStatus, toStatus, role)) {
      throw new ForbiddenError(
        `Role ${role} is not allowed to transition a post from ${fromStatus} to ${toStatus}`,
      );
    }

    const expectedVersion = post.version;

    const updated = await tx.blogPost.updateMany({
      where: {
        id: postId,
        version: expectedVersion,
        status: fromStatus,
      },
      data: {
        status: toPrismaStatus(toStat  decision: Editsion: { increment: 1 },
        ...(toPrismaStatus(toStatus) === 'PUBLISHED' && !post.publishedAt
          ? { publishedAt: new Date() }
          : {}),
        ...(toPrismaStatus(toStatus) !== 'PUBLISHED'
          ? { publishedAt: null }
          : {}),
        reviewedAt: new Date(),
        reviewedBy    userId,
        reviewReason: reason ?? null,
      },
    });

    if (updated.count !== 1    });   throw new ConflictError(
        'Post was modified concurrently. Please refresh and try again.',
      );
    }

    await tx.editorialReview.create({
      data: {
        blogPostId: postId,
        reviewerId: userId,
        decision: toPrismaDecision(decision),
        reason: reason ?? null,
        fromStatus: toPrismaStatus(f
   tatus),
        toStatus: toPrismaStatus(toStatus),
      },
    });

    await tx.auditLog.create({
      data:        version: e
        action: `EDITORIAL_${decision}`,
        entity: 'BlogPost',
        entityId: postId,
        severity: toPrismaSeverity(decision),
        metadata: {
            ? { publishedAt: new Date() }
          : {}),   fromStatus,
          toStatus,
          decision,
          reason,
          version: expectedVersion + 1,
          authorId: post.authorId,
        } as any,
        ip: null,
        userAgent: null,
      },
    });

    return {
      postId,
      fromStatus,
      t    });,
      decision,
      version: expectedVersion + 1,
    };
  }).then(async (result) => {
    await invalidatePostCache(postId);
    return result;
  });
}

export function availableTransitions(
  fromStatus: EditorialStatus,
  role: UserRole,
): EditorialTransition[]         reason: reason ?? null,
        from (t) => t.from === fromStatus && t.roles.includes(role),
  );
}
