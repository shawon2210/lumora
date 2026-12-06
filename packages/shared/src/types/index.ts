import {
  UserRole,
  SubscriptionStatus,
  NotificationType,
  MediaType,
  EditorialStatus,
  EditorialDecision,
  AuditSeverity,
} from '../enums';

export interface User {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  role: UserRole;
  subscription: SubscriptionStatus;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Session {
  id: string;
  userId: string;
  token: string;
  refreshToken: string;
  expiresAt: string;
  createdAt: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: PaginationMeta;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string[]>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string | null;
  author: Pick<User, 'id' | 'name' | 'avatar'>;
  status: EditorialStatus;
  version: number;
  tags: string[];
  publishedAt: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface MediaFile {
  id: string;
  url: string;
  type: MediaType;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
}

/**
 * Editorial workflow state machine.
 *
 * Defines which roles may perform each status transition and the
 * resulting target status for every editorial decision.
 */
export interface EditorialTransition {
  /** Action taken by the user (e.g. submit, approve, request changes, reject). */
  action: EditorialDecision;
  /** Status the post must currently be in. */
  from: EditorialStatus;
  /** Status the post moves to after the transition. */
  to: EditorialStatus;
  /** Roles permitted to execute this transition. */
  roles: UserRole[];
}

export interface EditorialDecisionInput {
  decision: EditorialDecision;
  reason?: string;
}

export interface EditorialAuditEntry {
  id: string;
  blogPostId: string;
  userId: string;
  action: EditorialDecision;
  fromStatus: EditorialStatus;
  toStatus: EditorialStatus;
  reason?: string;
  createdAt: string;
}

/**
 * Authoritative editorial transition graph.
 *
 * DRAFT --submit--> IN_REVIEW --approve--> PUBLISHED
 *                          --request_changes--> REQUEST_CHANGES --resubmit--> IN_REVIEW
 *                          --reject--> ARCHIVED
 *
 * Authors may submit their own drafts and resubmit after requesting changes.
 * Moderators and Admins may decide (approve / request changes / reject) posts in review.
 * Admins may execute any transition.
 */
export const EDITORIAL_TRANSITIONS: EditorialTransition[] = [
  {
    action: EditorialDecision.APPROVE,
    from: EditorialStatus.IN_REVIEW,
    to: EditorialStatus.PUBLISHED,
    roles: [UserRole.MODERATOR, UserRole.ADMIN],
  },
  {
    action: EditorialDecision.REQUEST_CHANGES,
    from: EditorialStatus.IN_REVIEW,
    to: EditorialStatus.REQUEST_CHANGES,
    roles: [UserRole.MODERATOR, UserRole.ADMIN],
  },
  {
    action: EditorialDecision.REJECT,
    from: EditorialStatus.IN_REVIEW,
    to: EditorialStatus.ARCHIVED,
    roles: [UserRole.MODERATOR, UserRole.ADMIN],
  },
  {
    action: EditorialDecision.APPROVE,
    from: EditorialStatus.DRAFT,
    to: EditorialStatus.IN_REVIEW,
    roles: [UserRole.USER, UserRole.MODERATOR, UserRole.ADMIN],
  },
  {
    action: EditorialDecision.APPROVE,
    from: EditorialStatus.REQUEST_CHANGES,
    to: EditorialStatus.IN_REVIEW,
    roles: [UserRole.USER, UserRole.MODERATOR, UserRole.ADMIN],
  },
];

export function isEditorialTransitionAllowed(
  from: EditorialStatus,
  to: EditorialStatus,
  role: UserRole,
): boolean {
  return EDITORIAL_TRANSITIONS.some(
    (t) => t.from === from && t.to === to && t.roles.includes(role),
  );
}

export function getAllowedTransitions(from: EditorialStatus, role: UserRole): EditorialTransition[] {
  return EDITORIAL_TRANSITIONS.filter((t) => t.from === from && t.roles.includes(role));
}

export function decisionToStatus(decision: EditorialDecision): EditorialStatus {
  switch (decision) {
    case EditorialDecision.APPROVE:
      return EditorialStatus.PUBLISHED;
    case EditorialDecision.REQUEST_CHANGES:
      return EditorialStatus.REQUEST_CHANGES;
    case EditorialDecision.REJECT:
      return EditorialStatus.ARCHIVED;
  }
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: string;
  entity: string;
  entityId: string | null;
  severity: AuditSeverity;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}
