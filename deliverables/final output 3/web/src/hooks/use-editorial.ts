import { useApiMutationWithUrl } from './use-api';
import type { EditorialStatus } from '@lumora/shared';

interface EditorialDecisionVariables {
  id: string;
  decision: 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
  reason?: string;
}

export function useSubmitForReview() {
  return useApiMutationWithUrl<{ version: number }, { id: string }>(
    'post',
    (vars) => `/blog/posts/${vars.id}/submit-for-review`,
  );
}

export function useEditorialDecision() {
  return useApiMutationWithUrl<
    { version: number; toStatus: EditorialStatus },
    EditorialDecisionVariables
  >('post', (vars) => `/blog/posts/${vars.id}/decision`);
}

export function usePublishPost() {
  return useApiMutationWithUrl<{ version: number }, { id: string }>(
    'post',
    (vars) => `/blog/posts/${vars.id}/publish`,
  );
}

export function useArchivePost() {
  return useApiMutationWithUrl<{ version: number }, { id: string }>(
    'post',
    (vars) => `/blog/posts/${vars.id}/archive`,
  );
}
