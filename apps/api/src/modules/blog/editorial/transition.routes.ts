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
 * @openapi
 * /blog/posts/{id}/submit-for-review:
 *   post:
 *     tags: [Editorial]
 *     summary: Submit a draft post for review (DRAFT -> IN_REVIEW)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Post submitted for review
 *       403:
 *         description: Role not allowed for this transition
 *       404:
 *         description: Post not found
 */
router.post(
  '/posts/:id/submit-for-review',
  authenticate,
  validate({ params: submitForReviewSchema }),
  auditLog('SUBMIT_FOR_REVIEW', 'BlogPost'),
  submitForReview,
);

/**
 * @openapi
 * /blog/posts/{id}/decision:
 *   post:
 *     tags: [Editorial]
 *     summary: Decide on a post in review (approve / request changes / reject)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [decision]
 *             properties:
 *               decision:
 *                 type: string
 *                 enum: [APPROVE, REQUEST_CHANGES, REJECT]
 *               reason:
 *                 type: string
 *     responses:
 *       200:
 *         description: Editorial decision applied
 *       403:
 *         description: Only moderators and admins can decide
 *       409:
 *         description: Post was modified concurrently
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
 * @openapi
 * /blog/posts/{id}/publish:
 *   post:
 *     tags: [Editorial]
 *     summary: Publish a post (IN_REVIEW -> PUBLISHED)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Post published
 *       403:
 *         description: Only moderators and admins can publish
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
 * @openapi
 * /blog/posts/{id}/archive:
 *   post:
 *     tags: [Editorial]
 *     summary: Archive a post (IN_REVIEW -> ARCHIVED)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Post archived
 *       403:
 *         description: Only moderators and admins can archive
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