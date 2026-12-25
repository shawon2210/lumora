import { Router } from 'express';
import { history, transition } from './editorial.controller';
import { authenticate } from '@/middleware/auth';
import { validate } from '@/middleware/validate';
import { paramsSchema, transitionSchema } from '@lumora/validators';

const router = Router();

/**
 * @openapi
 * /editorial/posts/{id}/transitions:
 *   post:
 *     tags: [Editorial]
 *     summary: Apply an editorial transition (submit, approve, request_changes, reject)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [action, version]
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [submit, approve, request_changes, reject]
 *               version:
 *                 type: integer
 *                 description: Version the reviewer observed; stale values return 409
 *               note:
 *                 type: string
 *     responses:
 *       200:
 *         description: Transition applied (post + editorial review)
 *       409:
 *         description: Stale version or transition not allowed from current status
 */
router.post(
  '/posts/:id/transitions',
  authenticate,
  validate({ body: transitionSchema, params: paramsSchema }),
  transition,
);

/**
 * @openapi
 * /editorial/posts/{id}/reviews:
 *   get:
 *     tags: [Editorial]
 *     summary: List editorial review history for a post
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Editorial review history
 *       404:
 *         description: Blog post not found
 */
router.get(
  '/posts/:id/reviews',
  authenticate,
  validate({ params: paramsSchema }),
  history,
);

export default router;
