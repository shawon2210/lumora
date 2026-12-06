# Artifact 3: Web and UI modifications for the editorial workflow

## UI package

### `packages/ui/src/components/editorial-status-badge.tsx`

- Added `EditorialStatusBadge`.
- Supports all five editorial statuses with distinct styling:
  - `DRAFT` — amber
  - `IN_REVIEW` — blue
  - `REQUEST_CHANGES` — orange
  - `PUBLISHED` — emerald
  - `ARCHIVED` — neutral
- Falls back to a neutral badge for unknown statuses.

### `packages/ui/src/components/editorial-decision-dialog.tsx`

- Added `EditorialDecisionDialog`.
- Supports `APPROVE`, `REQUEST_CHANGES`, and `REJECT` decisions.
- Accepts an `availableActions` configuration.
- Includes an optional reason textarea with a 1000-character limit.
- Disables actions while a decision is pending.

### `packages/ui/src/index.ts`

- Exported `EditorialStatusBadge`.
- Exported `EditorialDecisionDialog`.

## Web package

### `apps/web/src/hooks/use-editorial.ts`

- Added:
  - `useSubmitForReview()`
  - `useEditorialDecision()`
  - `usePublishPost()`
  - `useArchivePost()`

### `apps/web/src/hooks/index.ts`

- Exported all four editorial hooks.

### `apps/web/src/pages/dashboard/blog.tsx`

- Integrated `useAuthStore` for role checks (`MODERATOR` / `ADMIN`).
- Added per-post `availableActions()` logic.
- Added handlers:
  - `handleSubmitForReview()`
  - `handleEditorialDecision()`
  - `handlePublishPost()`
  - `handleArchivePost()`
- Added `runAction()` error handling with an inline error banner.
- Replaced plain status text with `EditorialStatusBadge`.
- Expanded the dropdown menu with:
  - Submit for review
  - Review
  - Publish
  - Archive
- Integrated `EditorialDecisionDialog` with per-post available actions.
- Added all six tabs:
  - All
  - Published
  - Drafts
  - In Review
  - Changes Requested
  - Archived
- Tab filters map to the correct API status values.
- Added horizontal overflow handling for the tab bar on small screens.

## Verification

- `pnpm --filter @lumora/ui typecheck` — passed.
- `pnpm --filter @lumora/web typecheck` — passed.
- `pnpm --filter @lumora/web build` — passed.
- `pnpm turbo lint --force` — passed for all packages.
