Artifact 1: Shared package modifications for editorial workflow

Changes to packages/shared/src/enums/index.ts:
- Added EditorialStatus enum (DRAFT, IN_REVIEW, REQUEST_CHANGES, PUBLISHED, ARCHIVED)
- Added EditorialDecision enum (APPROVE, REQUEST_CHANGES, REJECT)
- Added AuditSeverity enum (INFO, WARNING, ERROR)

Changes to packages/shared/src/types/index.ts:
- Added EditorialTransition interface
- Added EditorialDecisionInput interface
- Added EditorialAuditEntry interface
- Added EDITORIAL_TRANSITIONS constant with 5 transitions
- Added isEditorialTransitionAllowed() function
- Added getAllowedTransitions() function
- Added decisionToStatus() function
- Added AuditLogEntry interface

Changes to packages/validators/src/schemas/blog.ts:
- Updated createPostSchema status enum from ['DRAFT', 'PUBLISHED'] to ['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']
- Updated updatePostSchema to accept all 5 statuses
- Added submitForReviewSchema (requires id)
- Added publishPostSchema (requires id)
- Added archivePostSchema (requires id)
- Enhanced editorialDecisionSchema with optional 'reason' field (z.string().max(1000))
- Added type exports: CreatePostInput, UpdatePostInput, SubmitForReviewInput, PublishPostInput, ArchivePostInput, EditorialDecisionInput

Final output:
- `deliverables/final output 1/shared`
- `deliverables/final output 1/validators`

Verification:
- `pnpm --filter @lumora/shared typecheck` — passed
- `pnpm --filter @lumora/validators typecheck` — passed
- `pnpm turbo lint --force` — passed
- `pnpm --filter @lumora/api test` — 34/34 tests passed
