import type { Request, Response, NextFunction } from 'express';
import { editorialService } from './editorial.service';
import { sendSuccess } from '@/utils/response';

export async function transition(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await editorialService.transition(
      req.params.id as string,
      req.user as any,
      req.body,
    );
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function history(req: Request, res: Response, next: NextFunction) {
  try {
    const reviews = await editorialService.history(req.params.id as string);
    sendSuccess(res, reviews);
  } catch (err) {
    next(err);
  }
}
