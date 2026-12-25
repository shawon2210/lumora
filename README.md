# Lumora

Clarity in an Endlessly Noisy Universe.

A full-stack application with a production-ready API and React frontend featuring blog management, media uploads, user authentication, and admin dashboard.

## Tech Stack

### Backend (`apps/api`)
- **Node.js 20** — runtime
- **Express** — web framework
- **TypeScript** — type safety
- **Prisma** — database ORM
- **PostgreSQL** — database
- **Redis** — caching/session
- **JWT** — authentication
- **Passport.js** — OAuth strategies
- **Cloudinary** — media storage
- **Resend** — email service

### Frontend (`apps/web`)
- **React 19** — UI library
- **TypeScript** — type safety
- **Vite 6** — build tool
- **Tailwind CSS 3** — styling
- **TanStack Query** — data fetching
- **Zustand** — state management

## Architecture

```
apps/
├── api/           # Express API server
│   ├── modules/   # Feature modules (auth, blog, media, admin, etc.)
│   ├── middleware/ # Auth, CSRF, security, validation
│   └── utils/     # Helpers (email, jwt, pagination, etc.)
├── web/           # React frontend
packages/
├── database/      # Prisma client & schema
├── shared/        # Shared types & utilities
├── ui/            # UI components
└── validators/    # Zod validation schemas
```

## API Endpoints

| Module | Endpoints |
|--------|-----------|
| Auth | `/api/v1/auth` - Register, login, logout, refresh, forgot-password, OAuth |
| Blog | `/api/v1/blog` - Posts CRUD |
| Media | `/api/v1/media` - Upload, list, delete |
| Admin | `/api/v1/admin` - Users, analytics, audit logs |
| Notifications | `/api/v1/user/notifications` - List, read, unread count |
| User | `/api/v1/user` - Profile management |
| Search | `/api/v1/search` - Global search |

## Getting Started

### Prerequisites
- Node.js 20+
- pnpm 10+
- PostgreSQL 16+
- Redis (optional for development)

### Install & Run

```bash
# Install dependencies
pnpm install

# Setup environment
cp .env.example .env
# Edit .env with your values

# Run database migrations
pnpm --filter=@lumora/database prisma migrate dev

# Start development servers
pnpm dev
```

### Available Scripts

```bash
pnpm dev       # Start all dev servers
pnpm build     # Build all packages
pnpm test      # Run tests
pnpm lint      # Run ESLint
pnpm typecheck # Run TypeScript compiler
```

## Docker

```bash
# Build and start all services
docker-compose up -d

# API: http://localhost:3000
# Web: http://localhost:5173
```

## Environment Variables

Required in `.env`:
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_ACCESS_SECRET` - JWT signing secret (32+ chars)
- `JWT_REFRESH_SECRET` - Refresh token secret (32+ chars)
- `RESEND_API_KEY` - Email service API key
- `CLOUDINARY_*` - Media storage credentials
- `GOOGLE_*` / `GITHUB_*` - OAuth credentials (optional)

## Security Features

- ✅ httpOnly cookies for refresh tokens
- ✅ CSRF protection (double-submit cookie pattern)
- ✅ Security headers (CSP, HSTS, X-Frame-Options)
- ✅ Rate limiting
- ✅ RBAC authorization
- ✅ Input validation (Zod)

## Editorial Concurrency Pipeline (Verified Reference)

> Temporary recording reference. Everything between the markers can be copied to recreate the pipeline from the brownfield baseline, then deleted after recording.

<!-- RECORDING-REFERENCE:START -->

### Recreate order & verified commands

1. Edit the schema, validator, app mount, and Vitest config below.
2. Create the four files under `apps/api/src/modules/editorial/`.
3. Create the two test files under `apps/api/src/test/`.
4. Generate Prisma client, push the schema to the test database, and run the tests:

```bash
# Start PostgreSQL + Redis (containers restart automatically)
docker compose -f docker/docker-compose.yml up -d postgres redis

# Create the test database if missing
docker exec lumora-postgres psql -U postgres -tc \
  "SELECT 1 FROM pg_database WHERE datname = 'lumora_test'" \
  | grep -q 1 || docker exec lumora-postgres createdb -U postgres lumora_test

# Regenerate Prisma client after editing schema.prisma
pnpm --filter @lumora/database db:generate

# Sync the updated schema to the test database
cd packages/database
DATABASE_URL='postgresql://postgres:postgres@localhost:5432/lumora_test?schema=public' \
  ./node_modules/.bin/prisma db push --skip-generate
cd ../..

# Run the race benchmark (both candidates must have p95 < 50 ms)
pnpm --filter api exec vitest run --no-cache src/test/editorial-race.test.ts

# Run transition integration tests
pnpm --filter api exec vitest run --no-cache src/test/editorial-transitions.test.ts

# Run the full API suite
pnpm --filter api exec vitest run --no-cache
```

Expected benchmark output (8 concurrent reviewers, 25 measured rounds):

- Baseline unlocked read-modify-write: **8 applied decisions in every round** (known defect, not gated on latency).
- Candidate A (pessimistic `SELECT ... FOR UPDATE`): exactly **1 winner per round**, **p95 < 50 ms**.
- Candidate B (optimistic versioned CAS): exactly **1 winner per round**, **p95 < 50 ms** (winner shipped; `SKIP LOCKED` lets losers fail immediately).
- Full suite: **4 test files, 20 tests passed**.

### 1. Database schema — `packages/database/prisma/schema.prisma`

In `enum BlogPostStatus`, add the extra editorial states:

```prisma
enum BlogPostStatus {
  DRAFT
  IN_REVIEW
  CHANGES_REQUESTED
  PUBLISHED
  REJECTED
  ARCHIVED
}
```

In `model User`, add:

```prisma
  editorialReviews    EditorialReview[]
```

In `model BlogPost`, add the version column and relation:

```prisma
  version     Int             @default(0)
  editorialReviews EditorialReview[]
```

Add the new model:

```prisma
model EditorialReview {
  id         String         @id @default(cuid())
  postId     String
  reviewerId String
  action     String
  fromStatus BlogPostStatus
  toStatus   BlogPostStatus
  note       String?
  version    Int
  createdAt  DateTime       @default(now())

  post     BlogPost @relation(fields: [postId], references: [id], onDelete: Cascade)
  reviewer User     @relation(fields: [reviewerId], references: [id], onDelete: Cascade)

  @@index([postId])
  @@index([reviewerId])
  @@index([createdAt])
}
```

### 2. Validator — `packages/validators/src/schemas/blog.ts`

Add after `updatePostSchema`:

```ts
export const transitionSchema = z.object({
  action: z.enum(['submit', 'approve', 'request_changes', 'reject']),
  version: z.coerce.number().int().nonnegative(),
  note: z.string().max(2000).optional(),
});
```

And add the type export:

```ts
export type TransitionInput = z.infer<typeof transitionSchema>;
```

### 3. Vitest config — `apps/api/vitest.config.ts`

Full file (serial test files protect the p95 latency benchmark from bcrypt CPU contention):

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Run test files one at a time: the editorial concurrency benchmark
    // asserts a hard p95 latency budget and must not compete with the
    // bcrypt-heavy unit tests for CPU.
    fileParallelism: false,
    setupFiles: ['./src/test/setup.ts'],
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
    },
  },
});
```

### 4. App routes — `apps/api/src/app.ts`

Add the import after `blogRoutes`:

```ts
import editorialRoutes from '@/modules/editorial/editorial.routes';
```

Mount after `/blog`:

```ts
app.use(`${api}/editorial`, editorialRoutes);
```

### 5. `apps/api/src/modules/editorial/editorial.repository.ts`

```ts
import { prisma } from '@lumora/database';
import { Prisma } from '@prisma/client';
import type { BlogPostStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';

export interface ApplyTransitionInput {
  postId: string;
  reviewerId: string;
  action: string;
  expectedVersion: number;
  fromStatuses: BlogPostStatus[];
  toStatus: BlogPostStatus;
  note?: string;
}

const postSelect = {
  id: true,
  title: true,
  slug: true,
  status: true,
  version: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.BlogPostSelect;

const reviewInclude = {
  reviewer: { select: { id: true, name: true, avatar: true, role: true } },
} satisfies Prisma.EditorialReviewInclude;

type TransitionRow = {
  id: string;
  title: string;
  slug: string;
  status: BlogPostStatus;
  version: number;
  publishedAt: Date | null;
  updatedAt: Date;
  fromStatus: BlogPostStatus;
  reviewId: string;
};

export class EditorialRepository {
  findPostState(postId: string) {
    return prisma.blogPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        authorId: true,
        status: true,
        version: true,
        title: true,
        publishedAt: true,
      },
    });
  }

  /**
   * Atomic optimistic transition.
   *
   * One statement performs the compare-and-swap, the editorial review insert
   * and the audit insert. The `version = expectedVersion` guard (plus the
   * allowed source statuses) is the concurrency authority: when two reviewers
   * race, only one UPDATE matches. The loser observes an empty result set and
   * the API surfaces a 409.
   *
   * Keeping everything in a single round trip matters for latency: the row
   * lock is held only for the duration of that one statement. `SKIP LOCKED`
   * means reviewers that arrive while a decision is in flight fail fast
   * instead of queueing behind the winner's row lock; they receive a 409 and
   * can reload, while exactly one decision is still applied.
   */
  async applyTransition(input: ApplyTransitionInput) {
    const rows = await prisma.$queryRaw<TransitionRow[]>`
      WITH target AS (
        SELECT id, status
        FROM "BlogPost"
        WHERE id = ${input.postId}
          AND version = ${input.expectedVersion}
          AND status::text IN (${Prisma.join(input.fromStatuses)})
        FOR UPDATE SKIP LOCKED
      ), updated AS (
        UPDATE "BlogPost" AS p
        SET status = ${input.toStatus}::"BlogPostStatus",
            version = p.version + 1,
            "updatedAt" = NOW(),
            "publishedAt" = CASE
              WHEN ${input.toStatus} = 'PUBLISHED' THEN NOW()
              ELSE p."publishedAt"
            END
        FROM target t
        WHERE p.id = t.id
        RETURNING
          p.id,
          p.title,
          p.slug,
          p.status,
          p.version,
          p."publishedAt",
          p."updatedAt",
          t.status AS "fromStatus"
      ), review AS (
        INSERT INTO "EditorialReview"
          (id, "postId", "reviewerId", action, "fromStatus", "toStatus", note, version, "createdAt")
        SELECT
          ${randomUUID()},
          u.id,
          ${input.reviewerId},
          ${input.action},
          u."fromStatus",
          u.status,
          ${input.note ?? null},
          u.version,
          NOW()
        FROM updated u
        RETURNING id
      ), audit AS (
        INSERT INTO "AuditLog"
          (id, "userId", action, entity, "entityId", metadata, "createdAt")
        SELECT
          ${randomUUID()},
          ${input.reviewerId},
          ${`BLOG_${input.action.toUpperCase()}`},
          'BlogPost',
          u.id,
          jsonb_build_object(
            'action', ${input.action},
            'fromStatus', u."fromStatus",
            'toStatus', u.status,
            'version', u.version,
            'model', 'optimistic'
          ),
          NOW()
        FROM updated u
        RETURNING id
      )
      SELECT
        u.id,
        u.title,
        u.slug,
        u.status,
        u.version,
        u."publishedAt",
        u."updatedAt",
        u."fromStatus",
        (SELECT id FROM review) AS "reviewId"
      FROM updated u
    `;

    const row = rows[0];
    if (!row) return null;

    const [post, review] = await Promise.all([
      prisma.blogPost.findUniqueOrThrow({
        where: { id: row.id },
        select: postSelect,
      }),
      prisma.editorialReview.findUniqueOrThrow({
        where: { id: row.reviewId },
        include: reviewInclude,
      }),
    ]);

    return { post, review };
  }

  listReviews(postId: string) {
    return prisma.editorialReview.findMany({
      where: { postId },
      include: reviewInclude,
      orderBy: [{ createdAt: 'desc' }, { version: 'desc' }],
    });
  }
}

export const editorialRepository = new EditorialRepository();
```

### 6. `apps/api/src/modules/editorial/editorial.service.ts`

```ts
import type { BlogPostStatus } from '@prisma/client';
import type { TransitionInput } from '@lumora/validators';
import { editorialRepository } from './editorial.repository';
import { ConflictError, ForbiddenError, NotFoundError } from '@/utils/errors';

interface TransitionRule {
  from: BlogPostStatus[];
  to: BlogPostStatus;
  /** Roles allowed to drive the transition. Authors are checked separately for `submit`. */
  roles: Array<'USER' | 'ADMIN' | 'MODERATOR'>;
  authorOnly?: boolean;
}

const TRANSITIONS: Record<TransitionInput['action'], TransitionRule> = {
  submit: {
    from: ['DRAFT', 'CHANGES_REQUESTED'],
    to: 'IN_REVIEW',
    roles: ['USER', 'ADMIN', 'MODERATOR'],
    authorOnly: true,
  },
  approve: {
    from: ['IN_REVIEW'],
    to: 'PUBLISHED',
    roles: ['ADMIN', 'MODERATOR'],
  },
  request_changes: {
    from: ['IN_REVIEW'],
    to: 'CHANGES_REQUESTED',
    roles: ['ADMIN', 'MODERATOR'],
  },
  reject: {
    from: ['IN_REVIEW'],
    to: 'REJECTED',
    roles: ['ADMIN', 'MODERATOR'],
  },
};

type ServiceUser = {
  id: string;
  role: string;
};

export class EditorialService {
  async transition(postId: string, user: ServiceUser, input: TransitionInput) {
    const rule = TRANSITIONS[input.action];
    if (!rule) throw new NotFoundError('Transition');

    const post = await editorialRepository.findPostState(postId);
    if (!post) throw new NotFoundError('Blog post');

    const isAuthor = post.authorId === user.id;
    const isPrivileged = user.role === 'ADMIN';
    if (rule.authorOnly) {
      if (!isAuthor && !isPrivileged) {
        throw new ForbiddenError('Only the author can submit this post for review');
      }
    } else if (!rule.roles.includes(user.role as 'USER' | 'ADMIN' | 'MODERATOR')) {
      throw new ForbiddenError('Only editors or admins can review this post');
    }

    if (post.version !== input.version) {
      throw new ConflictError(
        `Stale review: post is at version ${post.version}, request used ${input.version}`,
      );
    }

    if (!rule.from.includes(post.status)) {
      throw new ConflictError(
        `Cannot ${input.action} a post in status ${post.status}; expected ${rule.from.join(' or ')}`,
      );
    }

    const result = await editorialRepository.applyTransition({
      postId,
      reviewerId: user.id,
      action: input.action,
      expectedVersion: input.version,
      fromStatuses: rule.from,
      toStatus: rule.to,
      note: input.note,
    });

    if (!result) {
      // Lost the compare-and-swap race or the row moved between the check and
      // the write: single decision already applied, return 409 to the loser.
      throw new ConflictError(
        'This post was updated by another reviewer. Reload and retry.',
      );
    }

    return result;
  }

  async history(postId: string) {
    const post = await editorialRepository.findPostState(postId);
    if (!post) throw new NotFoundError('Blog post');
    return editorialRepository.listReviews(postId);
  }
}

export const editorialService = new EditorialService();
```

### 7. `apps/api/src/modules/editorial/editorial.controller.ts`

```ts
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
```

### 8. `apps/api/src/modules/editorial/editorial.routes.ts`

```ts
import { Router } from 'express';
import { history, transition } from './editorial.controller';
import { authenticate } from '@/middleware/auth';
import { validate } from '@/middleware/validate';
import { paramsSchema, transitionSchema } from '@lumora/validators';

const router = Router();

/**
 * @openapi
 * /editorial/posts/{id}/transitions:
 *   post:
 *     tags: [Editorial]
 *     summary: Apply an editorial transition (submit, approve, request_changes, reject)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [action, version]
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [submit, approve, request_changes, reject]
 *               version:
 *                 type: integer
 *                 description: Version the reviewer observed; stale values return 409
 *               note:
 *                 type: string
 *     responses:
 *       200:
 *         description: Transition applied (post + editorial review)
 *       409:
 *         description: Stale version or transition not allowed from current status
 */
router.post(
  '/posts/:id/transitions',
  authenticate,
  validate({ body: transitionSchema, params: paramsSchema }),
  transition,
);

/**
 * @openapi
 * /editorial/posts/{id}/reviews:
 *   get:
 *     tags: [Editorial]
 *     summary: List editorial review history for a post
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Editorial review history
 *       404:
 *         description: Blog post not found
 */
router.get(
  '/posts/:id/reviews',
  authenticate,
  validate({ params: paramsSchema }),
  history,
);

export default router;
```

### 9. `apps/api/src/test/editorial-race.test.ts`

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { prisma } from '@lumora/database';
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Editorial approval concurrency harness.
 *
 * The baseline `ApprovalService` performs an unlocked read-modify-write:
 *
 *     const post = await findPost(id)          // read
 *     if (post.status !== 'DRAFT') reject      // check
 *     await updatePost(id, { status: 'PUBLISHED' }) // write
 *
 * Two reviewers hitting that path concurrently both read DRAFT before either
 * writes, so both "succeed" and the editorial decision is applied twice
 * (duplicate audit entries + a lost update). This file:
 *
 *   1. Characterizes that defect (the baseline test below is expected to show
 *      more than one applied decision until the pipeline is migrated).
 *   2. Benchmarks the two candidate architectures against the p95 < 50 ms
 *      target under concurrent reviewer load:
 *        - Candidate A: pessimistic `SELECT ... FOR UPDATE` row lock
 *        - Candidate B: optimistic versioned compare-and-swap (CAS)
 */

const REVIEWER_COUNT = 8;
const ROUNDS = 25;
const WARMUP_ROUNDS = 3;
const P95_TARGET_MS = 50;

type Decision = { applied: boolean; ms: number };

function p95(samples: number[]): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

async function seedPost() {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const author = await prisma.user.create({
    data: { email: `author-${suffix}@test.local`, name: 'Author' },
  });
  const reviewers = await Promise.all(
    Array.from({ length: REVIEWER_COUNT }, (_, i) =>
      prisma.user.create({
        data: {
          email: `reviewer-${i}-${suffix}@test.local`,
          name: `Reviewer ${i}`,
          role: 'MODERATOR',
        },
      }),
    ),
  );
  const post = await prisma.blogPost.create({
    data: {
      title: 'Concurrent editorial approval',
      slug: `race-${suffix}`,
      authorId: author.id,
      status: 'DRAFT',
    },
  });
  return { author, reviewers, post };
}

/**
 * Baseline: the unlocked read-modify-write currently used by the blog service.
 * A small async gap between read and write widens the interleaving window so
 * the lost update reproduces deterministically under concurrent reviewers.
 */
async function baselineApprove(postId: string, reviewerId: string): Promise<Decision> {
  const started = performance.now();
  const post = await prisma.blogPost.findUnique({
    where: { id: postId },
    select: { status: true },
  });
  if (post?.status !== 'DRAFT') {
    return { applied: false, ms: performance.now() - started };
  }

  // Simulates the in-flight work (validation, notification, etc.) that keeps
  // the transaction-less read and write apart in the real request path.
  await new Promise((resolve) => setTimeout(resolve, 5));

  await prisma.blogPost.update({
    where: { id: postId },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
  });
  await prisma.auditLog.create({
    data: {
      userId: reviewerId,
      action: 'BLOG_APPROVE',
      entity: 'BlogPost',
      entityId: postId,
      metadata: { reviewerId, state: 'DRAFT->PUBLISHED' },
    },
  });
  return { applied: true, ms: performance.now() - started };
}

/**
 * Candidate A: pessimistic locking. The row is taken with a blocking
 * `FOR UPDATE` for the whole check-and-write; one statement performs the
 * status-guarded UPDATE and audit insert so the row lock is held for a single
 * round trip. Concurrent reviewers queue behind the winner; once it commits,
 * PostgreSQL re-evaluates the WHERE clause against the new row version
 * (PUBLISHED) and the queued statements match zero rows.
 */
async function pessimisticApprove(postId: string, reviewerId: string): Promise<Decision> {
  const started = performance.now();
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    WITH target AS (
      SELECT id
      FROM "BlogPost"
      WHERE id = ${postId}
        AND status = 'DRAFT'
      FOR UPDATE
    ), updated AS (
      UPDATE "BlogPost" AS p
      SET status = 'PUBLISHED',
          "publishedAt" = NOW(),
          version = p.version + 1
      FROM target t
      WHERE p.id = t.id
      RETURNING p.id
    ), audit AS (
      INSERT INTO "AuditLog"
        (id, "userId", action, entity, "entityId", metadata, "createdAt")
      SELECT
        ${randomUUID()},
        ${reviewerId},
        'BLOG_APPROVE',
        'BlogPost',
        u.id,
        jsonb_build_object(
          'reviewerId', ${reviewerId},
          'state', 'DRAFT->PUBLISHED',
          'model', 'pessimistic'
        ),
        NOW()
      FROM updated u
      RETURNING id
    )
    SELECT id FROM updated
  `;
  return { applied: rows.length > 0, ms: performance.now() - started };
}

/**
 * Candidate B: optimistic concurrency. `version` is the compare-and-swap
 * token. A single CTE performs the guarded UPDATE and writes the audit row in
 * the same statement, so the CAS and the audit trail can never disagree and
 * the row lock is held for only one round trip. `SKIP LOCKED` makes reviewers
 * that arrive while a decision is in flight fail immediately instead of
 * queueing behind the winner. Losers match zero rows and observe a stale
 * writer (the API surfaces that as HTTP 409).
 */
async function optimisticApprove(
  postId: string,
  reviewerId: string,
  expectedVersion: number,
): Promise<Decision> {
  const started = performance.now();

  // The reviewer submits the version they observed when opening the review.
  // The UPDATE ... WHERE version = expected either wins or matches zero rows:
  // no pre-read, no lock queue. The audit insert only runs when the CAS won.
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    WITH target AS (
      SELECT id
      FROM "BlogPost"
      WHERE id = ${postId}
        AND status = 'DRAFT'
        AND version = ${expectedVersion}
      FOR UPDATE SKIP LOCKED
    ), updated AS (
      UPDATE "BlogPost" AS p
      SET status = 'PUBLISHED',
          "publishedAt" = NOW(),
          version = p.version + 1
      FROM target t
      WHERE p.id = t.id
      RETURNING p.id
    )
    INSERT INTO "AuditLog"
      (id, "userId", action, entity, "entityId", metadata, "createdAt")
    SELECT
      ${randomUUID()},
      ${reviewerId},
      'BLOG_APPROVE',
      'BlogPost',
      id,
      jsonb_build_object(
        'reviewerId', ${reviewerId},
        'state', 'DRAFT->PUBLISHED',
        'model', 'optimistic'
      ),
      NOW()
    FROM updated
    RETURNING id
  `;

  return { applied: rows.length > 0, ms: performance.now() - started };
}

async function runConcurrent(
  approve: (postId: string, reviewerId: string, expectedVersion: number) => Promise<Decision>,
  rounds = ROUNDS,
) {
  // Prime the connection pool / JIT before recording latency so the first
  // measured round is not an outlier. Warmup rounds are not asserted on.
  for (let round = 0; round < WARMUP_ROUNDS; round += 1) {
    const { reviewers, post } = await seedPost();
    await Promise.all(
      reviewers.map((reviewer) => approve(post.id, reviewer.id, post.version)),
    );
  }

  const winnerCounts: number[] = [];
  const samples: number[] = [];

  for (let round = 0; round < rounds; round += 1) {
    const { reviewers, post } = await seedPost();
    const decisions = await Promise.all(
      reviewers.map((reviewer) => approve(post.id, reviewer.id, post.version)),
    );

    winnerCounts.push(decisions.filter((d) => d.applied).length);
    samples.push(...decisions.map((d) => d.ms));
  }

  return {
    winners: winnerCounts,
    maxWinners: Math.max(...winnerCounts),
    totalApplied: winnerCounts.reduce((a, b) => a + b, 0),
    p95: p95(samples),
    samples: samples.length,
  };
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  // Keep the test database isolated between strategies.
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.blogPost.deleteMany();
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('editorial approval — race reproduction', () => {
  it('baseline unlocked read-modify-write applies more than one decision (known defect)', async () => {
    const result = await runConcurrent(baselineApprove, 10);

    // This is a characterization test: it documents the defect that the
    // editorial pipeline replaces. It should be deleted once the winning
    // architecture is wired into the API.
    console.log(
      `[baseline] applied decisions per round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`,
    );

    expect(result.totalApplied).toBeGreaterThan(result.winners.length);
    expect(result.maxWinners).toBeGreaterThan(1);
  }, 60_000);
});

describe('candidate architectures — race-free under concurrent reviewers', () => {
  it('Candidate A (pessimistic SELECT ... FOR UPDATE) applies exactly one decision and meets p95 < 50 ms', async () => {
    const result = await runConcurrent(pessimisticApprove);

    console.log(`[pessimistic] winners/round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`);

    // Candidate A is race-free and meets the p95 budget, but `FOR UPDATE`
    // still serializes all reviewers behind the winner; Candidate B keeps the
    // lower tail by making losers fail immediately with SKIP LOCKED.
    expect(result.maxWinners).toBe(1);
    expect(result.totalApplied).toBe(result.winners.length);
    expect(result.p95).toBeLessThan(P95_TARGET_MS);
  }, 120_000);

  it('Candidate B (optimistic versioned CAS) is race-free and meets p95 < 50 ms', async () => {
    const result = await runConcurrent(optimisticApprove);

    console.log(`[optimistic] winners/round: ${result.winners.join(', ')} | p95=${round(result.p95)}ms`);

    expect(result.maxWinners).toBe(1);
    expect(result.totalApplied).toBe(result.winners.length);
    // Winner: no lock queue, losers fail their CAS immediately.
    expect(result.p95).toBeLessThan(P95_TARGET_MS);
  }, 120_000);
});
```

### 10. `apps/api/src/test/editorial-transitions.test.ts`

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@lumora/database';
import { editorialService } from '@/modules/editorial/editorial.service';
import { ConflictError } from '@/utils/errors';

const REVIEWER_COUNT = 8;

function suffix() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function seedPost() {
  const id = suffix();
  const author = await prisma.user.create({
    data: { email: `author-${id}@test.local`, name: 'Author' },
  });
  const reviewers = await Promise.all(
    Array.from({ length: REVIEWER_COUNT }, (_, i) =>
      prisma.user.create({
        data: { email: `reviewer-${i}-${id}@test.local`, role: 'MODERATOR' },
      }),
    ),
  );
  const post = await prisma.blogPost.create({
    data: {
      title: 'Editorial transition',
      slug: `editorial-${id}`,
      authorId: author.id,
    },
  });
  return { author, reviewers, post };
}

async function cleanup(ids: { postId: string; userIds: string[] }) {
  await prisma.auditLog.deleteMany({ where: { entityId: ids.postId } });
  await prisma.editorialReview.deleteMany({ where: { postId: ids.postId } });
  await prisma.blogPost.deleteMany({ where: { id: ids.postId } });
  await prisma.user.deleteMany({ where: { id: { in: ids.userIds } } });
}

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('editorial transitions — production pipeline', () => {
  it('applies exactly one approval under concurrent reviewers and records one review + audit entry', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      const submitted = await editorialService.transition(post.id, author, {
        action: 'submit',
        version: post.version,
      });
      expect(submitted.post?.status).toBe('IN_REVIEW');
      expect(submitted.post?.version).toBe(1);

      const decisions = await Promise.allSettled(
        reviewers.map((reviewer) =>
          editorialService.transition(post.id, reviewer, {
            action: 'approve',
            version: 1,
          }),
        ),
      );

      const fulfilled = decisions.filter((d) => d.status === 'fulfilled');
      const rejected = decisions.filter((d) => d.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(REVIEWER_COUNT - 1);
      for (const rejection of rejected) {
        const reason = (rejection as PromiseRejectedResult).reason;
        expect(reason).toBeInstanceOf(ConflictError);
        expect(reason.statusCode).toBe(409);
      }

      const stored = await prisma.blogPost.findUniqueOrThrow({ where: { id: post.id } });
      expect(stored.status).toBe('PUBLISHED');
      expect(stored.version).toBe(2);
      expect(stored.publishedAt).not.toBeNull();

      expect(await prisma.editorialReview.count({ where: { postId: post.id } })).toBe(2);
      expect(await prisma.auditLog.count({ where: { entityId: post.id } })).toBe(2);

      const history = await editorialService.history(post.id);
      expect(history.map((entry) => entry.action)).toEqual(['approve', 'submit']);
    } finally {
      await cleanup(ids);
    }
  });

  it('rejects a stale version with a 409', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await editorialService.transition(post.id, author, {
        action: 'submit',
        version: post.version,
      });

      await editorialService.transition(post.id, reviewers[0], {
        action: 'approve',
        version: 1,
      });

      await expect(
        editorialService.transition(post.id, reviewers[1], {
          action: 'request_changes',
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    } finally {
      await cleanup(ids);
    }
  });

  it('rejects an illegal transition (approve before submit)', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await expect(
        editorialService.transition(post.id, reviewers[0], {
          action: 'approve',
          version: post.version,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    } finally {
      await cleanup(ids);
    }
  });

  it('only lets the author (or an admin) submit a post for review', async () => {
    const { author, reviewers, post } = await seedPost();
    const ids = { postId: post.id, userIds: [author.id, ...reviewers.map((r) => r.id)] };

    try {
      await expect(
        editorialService.transition(post.id, reviewers[0], {
          action: 'submit',
          version: post.version,
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
    } finally {
      await cleanup(ids);
    }
  });
});
```

<!-- RECORDING-REFERENCE:END -->

## License

MIT