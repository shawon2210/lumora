import type { Request, Response, NextFunction } from 'express';
import { blogService } from './blog.service';
import { sendPaginated, sendSuccess, sendMessage } from '@/utils/response';

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await blogService.listPosts(req.query);
    sendPaginated(res, result.posts, result.meta);
  } catch (err) {
    next(err);
  }
}

export async function getPost(req: Request, res: Response, next: NextFunction) {
  try {
    const post = await blogService.getPost(req.params.slug as string);
    sendSuccess(res, post);
  } catch (err) {
    next(err);
  }
}

export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    const post = await blogService.createPost(req.user as any, req.body);
    sendSuccess(res, post, undefined, 201);
  } catch (err) {
    next(err);
  }
}

export async function updatePost(req: Request, res: Response, next: NextFunction) {
  try {
    const post = await blogService.updatePost(req.params.id as string, req.user as any, req.body);
    sendSuccess(res, post);
  } catch (err) {
    next(err);
  }
}

export async function decideReview(req: Request, res: Response, next: NextFunction) {
  try {
    const post = await blogService.decideReview(
      req.params.id as string,
      req.user as { id: string; role: string },
      req.body.decision,
    );
    sendSuccess(res, post);
  } catch (err) {
    next(err);
  }
}

export async function deletePost(req: Request, res: Response, next: NextFunction) {
  try {
    await blogService.deletePost(req.params.id as string, req.user as any);
    sendMessage(res, 'Post deleted successfully');
  } catch (err) {
    next(err);
  }
}