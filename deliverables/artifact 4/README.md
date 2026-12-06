# Lumora Editorial Workflow Deliverables

This directory contains the original inputs, implementation notes, and final outputs for the editorial workflow feature.

All top-level entries follow the required `input N`, `artifact N`, and `final output N` naming. This overview is stored as `artifact 4/README.md`.

## Structure

```text
deliverables/
├── input 1/          Original shared + validators packages
├── input 2/          Original database + API packages
├── input 3/          Original UI + web packages
├── artifact 1/       Shared/validator change notes
├── artifact 2/       Database/API change notes
├── artifact 3/       UI/web change notes
├── artifact 4/       Deliverables overview
├── final output 1/   Updated shared + validators packages
├── final output 2/   Updated database + API packages
└── final output 3/   Updated UI + web packages
```

## Final Output Mapping

| Input | Final output | Artifact |
|---|---|---|
| `input 1/shared` | `final output 1/shared` | `artifact 1/CHANGES.md` |
| `input 1/validators` | `final output 1/validators` | `artifact 1/CHANGES.md` |
| `input 2/database` | `final output 2/database` | `artifact 2/CHANGES.md` |
| `input 2/api` | `final output 2/api` | `artifact 2/CHANGES.md` |
| `input 3/ui` | `final output 3/ui` | `artifact 3/CHANGES.md` |
| `input 3/web` | `final output 3/web` | `artifact 3/CHANGES.md` |

## Implemented Editorial Workflow

- Statuses: `DRAFT`, `IN_REVIEW`, `REQUEST_CHANGES`, `PUBLISHED`, `ARCHIVED`
- Decisions: `APPROVE`, `REQUEST_CHANGES`, `REJECT`
- Transitions:
  - `DRAFT → IN_REVIEW`
  - `IN_REVIEW → PUBLISHED`
  - `IN_REVIEW → REQUEST_CHANGES`
  - `IN_REVIEW → ARCHIVED`
  - `REQUEST_CHANGES → IN_REVIEW`
- Role-gated transition validation
- Optimistic concurrency control using post `version`
- Atomic editorial review and audit-log writes
- Post-commit Redis cache invalidation
- Best-effort email notifications
- Six dashboard tabs and per-post editorial actions
- Editorial status badges and decision dialog

## Verification

| Check | Result |
|---|---|
| `pnpm turbo typecheck --force` | Passed (9/9 tasks) |
| `pnpm --filter @lumora/api test` | Passed (34/34 tests) |
| `pnpm --filter @lumora/api build` | Passed |
| `pnpm --filter @lumora/web build` | Passed |
| `pnpm turbo lint --force` | Passed (9/9 tasks) |
| `prisma validate` | Passed |
| `pnpm db:seed` | Passed |
| End-to-end API smoke tests | Passed for submit, decision, publish, and archive |

## Notes

- Final outputs reflect the current implemented repository state.
- The final outputs include compiled `dist` artifacts where the package produces them.
- `node_modules` directories are retained from the provided inputs so the packages remain directly runnable.
- The repository tracks a local embedded PostgreSQL data directory under `.tools/pg/data`; running the seed and smoke tests updates those binary files. They are not feature source code.
