export const P95_TARGET_MS = 50;

export const EDITORIAL_STATUSES = ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED'] as const;
export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const EDITORIAL_DECISIONS = ['approve', 'request_changes', 'reject'] as const;
export type EditorialDecision = (typeof EDITORIAL_DECISIONS)[number];

export type TransitionArchitecture = 'lost-update' | 'pessimistic-row-lock' | 'optimistic-cas';

export interface EditorialSnapshot {
  id: string;
  status: EditorialStatus;
  version: number;
}

export interface EditorialStore {
  read(id: string): Promise<EditorialSnapshot | null>;
  compareAndSwap(
    id: string,
    expectedVersion: number,
    from: EditorialStatus,
    to: EditorialStatus,
  ): Promise<boolean>;
}

export interface AttemptResult {
  reviewerId: string;
  applied: boolean;
  latencyMs: number;
  lockWaitMs: number;
  outcome: 'applied' | 'conflict' | 'illegal' | 'missing';
}

export interface ArchitectureReport {
  name: TransitionArchitecture;
  attempts: AttemptResult[];
  applied: number;
  p95Ms: number;
  raceFree: boolean;
  meetsP95: boolean;
}

export function nextStatus(decision: EditorialDecision): EditorialStatus {
  switch (decision) {
    case 'approve':
      return 'PUBLISHED';
    case 'request_changes':
      return 'DRAFT';
    case 'reject':
      return 'ARCHIVED';
  }
}
