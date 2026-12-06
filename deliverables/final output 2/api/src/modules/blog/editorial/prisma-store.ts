import type { BlogPostStatus } from '@prisma/client';
import { blogRepository } from '../blog.repository';
import type { EditorialSnapshot, EditorialStatus, EditorialStore } from './types';

function asEditorialStatus(status: BlogPostStatus): EditorialStatus {
  return status as EditorialStatus;
}

export const prismaEditorialStore: EditorialStore = {
  async read(id: string): Promise<EditorialSnapshot | null> {
    const post = await blogRepository.readEditorialVersion(id);
    if (!post) return null;
    return { id: post.id, status: asEditorialStatus(post.status), version: post.version };
  },

  compareAndSwap(id, expectedVersion, from, to) {
    return blogRepository.compareAndSwapStatus({
      id,
      expectedVersion,
      from,
      to,
      publish: to === 'PUBLISHED',
    });
  },
};
