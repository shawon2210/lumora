# Artifact 2: Database and API modifications for the editorial workflow

## Database package

### `packages/database/prisma/schema.prisma`

- Added `REQUEST_CHANGES` to the `BlogPostStatus` enum:
  - `DRAFT`, `IN_REVIEW`, `REQUEST_CHANGES`, `PUBLISHED`, `ARCHIVED`
- Added `EditorialDecision` enum:
  - `APPROVE`, `REQUEST_CHANGES`, `REJECT`
- Added `AuditSeverity` enum:
  - `INFO`, `WARNING`, `ERROR`
- Added editorial review fields to `BlogPost`:
  - `reviewedAt DateTime?`
  - `reviewReason String?`
  - `reviewedById String?`
- Added `BlogPost.reviewedBy` relation to `User` via `PostReviewer`.
- Added `BlogPost.reviews EditorialReview[]`.
- Added `User.reviewedPosts BlogPost[] @relation("PostReviewer")`.
- Added `User.editorialReviews EditorialReview[]`.
- Added `EditorialReview` model:
  - `id`, `blogPostId`, `reviewerId`, `decision`, `reason`, `fromStatus`, `toStatus`, `createdAt`
  - Relations to `BlogPost` and `User`
  - Indexes on `blogPostId`, `reviewerId`, `decision`, `createdAt`
- Added `AuditLog.severity AuditSeverity @default(INFO)`.
- Added `@@index([reviewedById])` on `BlogPost`.

### `packages/database/src/seed.ts`

- Added three workflow-state sample posts:
  - `Designing for Calm` — `IN_REVIEW`
  - `The Cost of Constant Connectivity` — `REQUEST_CHANGES`
  - `Legacy Roadmap` — `ARCHIVED`
- Populated `reviewedAt`, `reviewedById`, and `reviewReason` where appropriate.
- Only sets `publishedAt` for posts whose status is `PUBLISHED`.

## API package

### `apps/api/src/modules/blog/editorial/transition.service.ts`

- Added `executeEditorialTransition()` with:
  - Atomic PostgreSQL `prisma.$transaction`
  - Role-gated transition lookup against `EDITORIAL_TRANSITIONS`
  - Target-status pinning for submit, publish, and archive operations
  - Optimistic concurrency control using `version` and `status` in `updateMany`
  - `publishedAt` handling on publish and non-publish transitions
  - `reviewedAt`, `reviewedById`, and `reviewReason` persistence
  - `editorialReview.create()` decision history
  - `auditLog.create()` entry with severity derived from the decision
  - Post-commit Redis cache invalidation
  - Best-effort email notification after commit
- Added `availableTransitions()` helper.
- Notification mapping:
  - `PUBLISHED` → `notifyPostApproved`
  - `REQUEST_CHANGES` → `notifyPostChangesRequested`
  - `ARCHIVED` → `notifyPostRejected`

### `apps/api/src/utils/email.ts`

- Added `notifyPostApproved()`.
- Added `notifyPostChangesRequested()`.
- Added `notifyPostRejected()`.
- Added HTML escaping for post titles, author names, reasons, and URLs.
- Treats `RESEND_API_KEY="disabled"` as disabled so development logs emails instead of calling Resend.

### `apps/api/src/modules/blog/editorial/transition.controller.ts`

- Added handlers:
  - `submitForReview`
  - `decideReview`
  - `publishPost`
  - `archivePost`

### `apps/api/src/modules/blog/editorial/transition.routes.ts`

- Added routes:
  - `POST /blog/posts/:id/submit-for-review`
  - `POST /blog/posts/:id/decision`
  - `POST /blog/posts/:id/publish`
  - `POST /blog/posts/:id/archive`
- Applies authentication, role checks, and Zod validation.
- Decision, publish, and archive routes require `MODERATOR` or higher.
- Removed route-level audit middleware to avoid duplicate audit entries; the transition service writes the authoritative audit record.

### `apps/api/src/modules/blog/blog.routes.ts`

- Mounted `transitionRoutes` on the blog router.
- Removed the old standalone decision route.
- Updated OpenAPI status enums to include `IN_REVIEW` and `REQUEST_CHANGES`.

### Tests

- `apps/api/src/test/editorial-transition.test.ts`
  - Transition graph tests
  - Zod schema tests
  - Mocked service tests for success, illegal transition, optimistic conflict, and missing post
- Additional API tests cover editorial race behavior and benchmark behavior.

## Verification

- `prisma validate` — passed.
- `pnpm --filter @lumora/database db:seed` — passed.
- `pnpm --filter @lumora/api test` — 34/34 tests passed.
- `pnpm --filter @lumora/api build` — passed.
- End-to-end smoke checks passed for:
  - `DRAFT → IN_REVIEW`
  - `IN_REVIEW → REQUEST_CHANGES`
  - `IN_REVIEW → PUBLISHED`
  - `IN_REVIEW → ARCHIVED`
