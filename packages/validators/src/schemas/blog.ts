import { z } from 'zod';

export const createPostSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200, 'Title must be at most 200 characters'),
  excerpt: z.string().min(1, 'Excerpt is required').max(500, 'Excerpt must be at most 500 characters'),
  content: z.string().min(1, 'Content is required'),
  coverImage: z.string().url().optional(),
  tags: z.array(z.string()).max(10, 'Maximum 10 tags allowed').optional(),
  status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']).default('DRAFT'),
});

export const updatePostSchema = createPostSchema.partial().extend({
  status: z.enum(['DRAFT', 'IN_REVIEW', 'REQUEST_CHANGES', 'PUBLISHED', 'ARCHIVED']).optional(),
});

export const submitForReviewSchema = z.object({
  id: z.string().min(1, 'Post ID is required'),
});

export const publishPostSchema = z.object({
  id: z.string().min(1, 'Post ID is required'),
});

export const archivePostSchema = z.object({
  id: z.string().min(1, 'Post ID is required'),
});

export const editorialDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REQUEST_CHANGES', 'REJECT']),
  reason: z.string().max(1000, 'Reason must be at most 1000 characters').optional(),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type SubmitForReviewInput = z.infer<typeof submitForReviewSchema>;
export type PublishPostInput = z.infer<typeof publishPostSchema>;
export type ArchivePostInput = z.infer<typeof archivePostSchema>;
export type EditorialDecisionInput = z.infer<typeof editorialDecisionSchema>;
