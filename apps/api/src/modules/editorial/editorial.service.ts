import type { BlogPostStatus } from '@prisma/client';
import type { TransitionInput } from '@lumora/validators';
import { editorialRepository } from './editorial.repository';
import { ConflictError, ForbiddenError, NotFoundError } from '@/utils/errors';

interface TransitionRule {
  from: BlogPostStatus[];
  to: BlogPostStatus;
  /** Roles allowed to drive the transition. Authors are checked separately for `submit`. */
  roles: Array<'USER' | 'ADMIN' | 'MODERATOR'>;
  authorOnly?: boolean;
}

const TRANSITIONS: Record<TransitionInput['action'], TransitionRule> = {
  submit: {
    from: ['DRAFT', 'CHANGES_REQUESTED'],
    to: 'IN_REVIEW',
    roles: ['USER', 'ADMIN', 'MODERATOR'],
    authorOnly: true,
  },
  approve: {
    from: ['IN_REVIEW'],
    to: 'PUBLISHED',
    roles: ['ADMIN', 'MODERATOR'],
  },
  request_changes: {
    from: ['IN_REVIEW'],
    to: 'CHANGES_REQUESTED',
    roles: ['ADMIN', 'MODERATOR'],
  },
  reject: {
    from: ['IN_REVIEW'],
    to: 'REJECTED',
    roles: ['ADMIN', 'MODERATOR'],
  },
};

type ServiceUser = {
  id: string;
  role: string;
};

export class EditorialService {
  async transition(postId: string, user: ServiceUser, input: TransitionInput) {
    const rule = TRANSITIONS[input.action];
    if (!rule) throw new NotFoundError('Transition');

    const post = await editorialRepository.findPostState(postId);
    if (!post) throw new NotFoundError('Blog post');

    const isAuthor = post.authorId === user.id;
    const isPrivileged = user.role === 'ADMIN';
    if (rule.authorOnly) {
      if (!isAuthor && !isPrivileged) {
        throw new ForbiddenError('Only the author can submit this post for review');
      }
    } else if (!rule.roles.includes(user.role as 'USER' | 'ADMIN' | 'MODERATOR')) {
      throw new ForbiddenError('Only editors or admins can review this post');
    }

    if (post.version !== input.version) {
      throw new ConflictError(
        `Stale review: post is at version ${post.version}, request used ${input.version}`,
      );
    }

    if (!rule.from.includes(post.status)) {
      throw new ConflictError(
        `Cannot ${input.action} a post in status ${post.status}; expected ${rule.from.join(' or ')}`,
      );
    }

    const result = await editorialRepository.applyTransition({
      postId,
      reviewerId: user.id,
      action: input.action,
      expectedVersion: input.version,
      fromStatuses: rule.from,
      toStatus: rule.to,
      note: input.note,
    });

    if (!result) {
      // Lost the compare-and-swap race or the row moved between the check and
      // the write: single decision already applied, return 409 to the loser.
      throw new ConflictError(
        'This post was updated by another reviewer. Reload and retry.',
      );
    }

    return result;
  }

  async history(postId: string) {
    const post = await editorialRepository.findPostState(postId);
    if (!post) throw new NotFoundError('Blog post');
    return editorialRepository.listReviews(postId);
  }
}

export const editorialService = new EditorialService();
