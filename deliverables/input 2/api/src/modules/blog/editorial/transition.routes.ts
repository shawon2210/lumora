import { Router } from 'express';
import {
  submitForReview,
  decideReview,
  publishPost,
  archivePost,
} from './transition.controller';
import { authenticate } from '@/middleware/auth';
import { requireRole } from '@/middleware/rbac';
import { validate } from '@/middleware/validate';
import { auditLog } from '@/middleware/audit';
import {
  editorialDecisionSchema,
  submitForReviewSchema,
  publishPostSchema,
  archivePostSchema,
  paramsSchema,
} from '@lumora/validators';

const router = Router();

/**
 * Submit a draft post for editorial review (DRAFT -> IN_REVIEW).
 * Available to the post author, moderators, and admins.
 */
router.post(
  '/posts/:id/submit-for-review',
  authenticate,
  validate({ params: submitForReviewSchema }),
  auditLog('SUBMIT_FOR_REVIEW', 'BlogPost'),
  submitForReview,
);

/**
 * Decide on a post in review (approve / request_changes / reject).
 * Available to moderators and admins.
 */
router.post(
  '/posts/:id/decision',
  authenticate,
  requireRole('MODERATOR'),
  validate({ body: editorialDecisionSchema, params: paramsSchema }),
  auditLog('EDITORIAL_DECISION', 'BlogPost'),
  decideReview,
);

/**
 * Publish a post (IN_REVIEW -> PUBLISHED).
 * Available to moderators and admins.
 */
router.post(
  '/posts/:id/publish',
  authenticate,
  requireRole('MODERATOR'),
  validate({ params: publishPostSchema }),
  auditLog('PUBLISH', 'BlogPost'),
  publishPost,
);

/**
 * Archive a post (IN_REVIEW -> ARCHIVED).
 * Available to moderators and admins.
 */
router.post(
  '/posts/:id/archive',
  authenticate,
  requireRole('MODERATOR'),
  validate({ params: archivePostSchema }),
  auditLog('ARCHIVE', 'BlogPost'),
  archivePost,
);

export default router;