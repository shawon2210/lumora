import type { Request, Response, NextFunction } from 'express';
import { UserRole, EditorialDecision, EditorialStatus } from '@lumora/shared';
import { executeEditorialTransition } from './transition.service';
import { sendSuccess } from '@/utils/response';

function user(req: Request): { id: string; role: UserRole } {
  return req.user as { id: string; role: UserRole };
}

export async function submitForReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await executeEditorialTransition(
      req.params.id as string,
      user(req).id,
      user(req).role,
      EditorialDecision.APPROVE,
      undefined,
      EditorialStatus.IN_REVIEW,
    );
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function decideReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await executeEditorialTransition(
      req.params.id as string,
      user(req).id,
      user(req).role,
      req.body.decision as EditorialDecision,
      req.body.reason as string | undefined,
    );
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function publishPost(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await executeEditorialTransition(
      req.params.id as string,
      user(req).id,
      user(req).role,
      EditorialDecision.APPROVE,
      undefined,
      EditorialStatus.PUBLISHED,
    );
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function archivePost(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await executeEditorialTransition(
      req.params.id as string,
      user(req).id,
      user(req).role,
      EditorialDecision.REJECT,
      undefined,
      EditorialStatus.ARCHIVED,
    );
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}