import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  EditorialStatus,
  EditorialDecision,
  UserRole,
} from '@lumora/shared';
import {
  isEditorialTransitionAllowed,
  getAllowedTransitions,
  decisionToStatus,
  EDITORIAL_TRANSITIONS,
} from '@lumora/shared';
import {
  createPostSchema,
  updatePostSchema,
  editorialDecisionSchema,
  submitForReviewSchema,
  publishPostSchema,
  archivePostSchema,
} from '@lumora/validators';
import { prisma } from '@lumora/database';
import { executeEditorialTransition } from '../modules/blog/editorial/transition.service';

describe('editorial transition logic', () => {
  it('allows moderator to approve IN_REVIEW -> PUBLISHED', () => {
    expect(
      isEditorialTransitionAllowed(
        'IN_REVIEW' as EditorialStatus,
        'PUBLISHED' as EditorialStatus,
        'MODERATOR' as UserRole,
      ),
    ).toBe(true);
  });

  it('denies user from approving IN_REVIEW -> PUBLISHED', () => {
    expect(
      isEditorialTransitionAllowed(
        'IN_REVIEW' as EditorialStatus,
        'PUBLISHED' as EditorialStatus,
        'USER' as UserRole,
      ),
    ).toBe(false);
  });

  it('allows any role to submit DRAFT -> IN_REVIEW', () => {
    for (const role of ['USER', 'MODERATOR', 'ADMIN'] as UserRole[]) {
      expect(
        isEditorialTransitionAllowed(
          'DRAFT' as EditorialStatus,
          'IN_REVIEW' as EditorialStatus,
          role,
        ),
      ).toBe(true);
    }
  });

  it('denies illegal DRAFT -> PUBLISHED transition even for admin', () => {
    expect(
      isEditorialTransitionAllowed(
        'DRAFT' as EditorialStatus,
        'PUBLISHED' as EditorialStatus,
        'ADMIN' as UserRole,
      ),
    ).toBe(false);
  });

  it('returns approve, request_changes and reject for moderator on IN_REVIEW', () => {
    const transitions = getAllowedTransitions(
      'IN_REVIEW' as EditorialStatus,
      'MODERATOR' as UserRole,
    );
    const actions = transitions.map((t) => t.action);
    expect(actions).toContain('APPROVE' as EditorialDecision);
    expect(actions).toContain('REQUEST_CHANGES' as EditorialDecision);
    expect(actions).toContain('REJECT' as EditorialDecision);
  });

  it('decisionToStatus maps each decision to its target status', () => {
    expect(decisionToStatus('APPROVE' as EditorialDecision)).toBe(
      'PUBLISHED' as EditorialStatus,
    );
    expect(decisionToStatus('REQUEST_CHANGES' as EditorialDecision)).toBe(
      'REQUEST_CHANGES' as EditorialStatus,
    );
    expect(decisionToStatus('REJECT' as EditorialDecision)).toBe(
      'ARCHIVED' as EditorialStatus,
    );
  });

  it('EDITORIAL_TRANSITIONS defines all expected transitions', () => {
    expect(EDITORIAL_TRANSITIONS.length).toBeGreaterThanOrEqual(5);
  });
});

describe('editorial Zod schemas', () => {
  it('createPostSchema accepts DRAFT, IN_REVIEW, PUBLISHED and ARCHIVED', () => {
    for (const status of ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'] as const) {
      const result = createPostSchema.safeParse({
        title: 'Test',
        excerpt: 'Excerpt',
        content: 'Content',
        status,
      });
      expect(result.success).toBe(true);
    }
  });

  it('createPostSchema rejects REQUEST_CHANGES as a creation status', () => {
    const result = createPostSchema.safeParse({
      title: 'Test',
      excerpt: 'Excerpt',
      content: 'Content',
      status: 'REQUEST_CHANGES',
    });
    expect(result.success).toBe(false);
  });

  it('updatePostSchema accepts REQUEST_CHANGES', () => {
    const result = updatePostSchema.safeParse({ status: 'REQUEST_CHANGES' });
    expect(result.success).toBe(true);
  });

  it('editorialDecisionSchema accepts APPROVE, REQUEST_CHANGES and REJECT', () => {
    for (const decision of ['APPROVE', 'REQUEST_CHANGES', 'REJECT'] as const) {
      const result = editorialDecisionSchema.safeParse({ decision });
      expect(result.success).toBe(true);
    }
  });

  it('editorialDecisionSchema rejects invalid decisions', () => {
    const result = editorialDecisionSchema.safeParse({ decision: 'PUBLISH' });
    expect(result.success).toBe(false);
  });

  it('submitForReviewSchema requires id', () => {
    expect(submitForReviewSchema.safeParse({ id: 'post-1' }).success).toBe(true);
    expect(submitForReviewSchema.safeParse({}).success).toBe(false);
  });

  it('publishPostSchema and archivePostSchema require id', () => {
    expect(publishPostSchema.safeParse({ id: 'post-1' }).success).toBe(true);
    expect(archivePostSchema.safeParse({ id: 'post-1' }).success).toBe(true);
    expect(publishPostSchema.safeParse({}).success).toBe(false);
    expect(archivePostSchema.safeParse({}).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Transition service unit tests (mocked Prisma)
// ---------------------------------------------------------------------------

const mockPost = {
  id: 'post-123',
  status: 'IN_REVIEW',
  version: 1,
  authorId: 'author-1',
  title: 'Test Post',
  publishedAt: null,
};

function buildMockTx(overrides: Record<string, unknown> = {}) {
  const updatedPost = { ...mockPost, ...(overrides.post as object | undefined) };
  const tx: Record<string, unknown> = {
    blogPost: {
      findUnique: vi.fn().mockResolvedValue(updatedPost),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    editorialReview: {
      create: vi.fn().mockResolvedValue({ id: 'review-1' }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
    },
    ...(overrides.tx as object),
  };
  return { tx, updatedPost };
}

vi.mock('@lumora/database', () => ({
  prisma: {
    blogPost: { findUnique: vi.fn(), updateMany: vi.fn() },
    editorialReview: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (callback: (tx: Record<string, unknown>) => unknown) => {
      return callback({
        blogPost: { findUnique: vi.fn(), updateMany: vi.fn() },
        editorialReview: { create: vi.fn() },
        auditLog: { create: vi.fn() },
      });
    }),
  },
}));

vi.mock('@/config/redis', () => ({
  getRedis: vi.fn().mockRejectedValue(new Error('Redis unavailable')),
}));

describe('executeEditorialTransition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default $transaction: invoke callback with a fresh mock tx
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
      const tx = buildMockTx().tx;
      return callback(tx);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies an APPROVE transition inside a transaction', async () => {
    const tx = buildMockTx().tx;
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
      return callback(tx);
    });
    vi.mocked(tx.blogPost.findUnique).mockResolvedValue(mockPost);

    const result = await executeEditorialTransition(
      'post-123',
      'reviewer-1',
      'MODERATOR' as UserRole,
      'APPROVE' as EditorialDecision,
      'Looks good',
    );

    expect(result.decision).toBe('APPROVE');
    expect(result.toStatus).toBe('PUBLISHED');
    expect(result.fromStatus).toBe('IN_REVIEW');
    expect(result.version).toBe(2);
    expect(tx.blogPost.updateMany).toHaveBeenCalled();
    expect(tx.editorialReview.create).toHaveBeenCalled();
    expect(tx.auditLog.create).toHaveBeenCalled();
  });

  it('rejects when the post is not in the expected status', async () => {
    const tx = buildMockTx({ post: { status: 'PUBLISHED' } }).tx;
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
      return callback(tx);
    });
    vi.mocked(tx.blogPost.findUnique).mockResolvedValue({
      ...mockPost,
      status: 'PUBLISHED',
    });

    await expect(
      executeEditorialTransition(
        'post-123',
        'reviewer-1',
        'MODERATOR' as UserRole,
        'APPROVE' as EditorialDecision,
      ),
    ).rejects.toThrow(/not allowed/);
  });

  it('throws ConflictError when concurrent modification changes the version', async () => {
    const tx = buildMockTx().tx;
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
      return callback(tx);
    });
    vi.mocked(tx.blogPost.findUnique).mockResolvedValue(mockPost);
    vi.mocked(tx.blogPost.updateMany).mockResolvedValue({ count: 0 });

    await expect(
      executeEditorialTransition(
        'post-123',
        'reviewer-1',
        'MODERATOR' as UserRole,
        'APPROVE' as EditorialDecision,
      ),
    ).rejects.toThrow(/concurrently/);
  });

  it('throws NotFoundError when post does not exist', async () => {
    const tx = buildMockTx().tx;
    vi.mocked(prisma.$transaction).mockImplementation(async (callback) => {
      return callback(tx);
    });
    vi.mocked(tx.blogPost.findUnique).mockResolvedValue(null);

    await expect(
      executeEditorialTransition(
        'post-123',
        'reviewer-1',
        'MODERATOR' as UserRole,
        'APPROVE' as EditorialDecision,
      ),
    ).rejects.toThrow(/not found/i);
  });
});
