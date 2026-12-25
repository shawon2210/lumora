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

> Temporary recording reference. Delete this whole section (`RECORDING-REFERENCE`) after the walkthrough is recorded.

<!-- RECORDING-REFERENCE:START -->

### Verified run commands

```bash
# 1. Start PostgreSQL + Redis (containers restart automatically)
docker compose -f docker/docker-compose.yml up -d postgres redis

# 2. Create the test database if it does not exist yet
docker exec lumora-postgres psql -U postgres -tc \
  "SELECT 1 FROM pg_database WHERE datname = 'lumora_test'" \
  | grep -q 1 || docker exec lumora-postgres createdb -U postgres lumora_test

# 3. Sync the Prisma schema to the test database
cd packages/database
DATABASE_URL='postgresql://postgres:postgres@localhost:5432/lumora_test?schema=public' \
  ./node_modules/.bin/prisma db push --skip-generate
cd ../..

# 4. Run the race benchmark, transition tests, and full API suite
pnpm --filter api exec vitest run --no-cache src/test/editorial-race.test.ts
pnpm --filter api exec vitest run --no-cache src/test/editorial-transitions.test.ts
pnpm --filter api exec vitest run --no-cache
```

Expected benchmark evidence (8 concurrent reviewers, 25 measured rounds):

- Baseline unlocked read-modify-write: **8 applied decisions in every round** (race reproduced), p95 ~23–72 ms (defect characterization; not a latency target).
- Candidate A (pessimistic `SELECT ... FOR UPDATE`): exactly **1 winner per round**, p95 ~9–15 ms (**passes p95 < 50 ms**).
- Candidate B (optimistic versioned CAS): exactly **1 winner per round**, p95 ~4–8 ms (**passes p95 < 50 ms**; lower tail because losers return immediately via `SKIP LOCKED`; winner shipped).

Both candidate architectures are gated on the hard `p95 < 50 ms` target in `src/test/editorial-race.test.ts`.

### Candidate A — pessimistic benchmark (single-statement `FOR UPDATE`)

```ts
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
```

### Database schema changes (`packages/database/prisma/schema.prisma`)

```prisma
enum BlogPostStatus {
  DRAFT
  IN_REVIEW
  CHANGES_REQUESTED
  PUBLISHED
  REJECTED
  ARCHIVED
}

model BlogPost {
  id          String          @id @default(cuid())
  title       String
  slug        String          @unique
  // ...existing fields...
  authorId    String
  status      BlogPostStatus  @default(DRAFT)
  version     Int             @default(0)
  publishedAt DateTime?
  createdAt   DateTime        @default(now())
  updatedAt   DateTime        @updatedAt

  author           User              @relation(fields: [authorId], references: [id], onDelete: Cascade)
  tags             BlogPostTag[]
  categories       BlogPostCategory[]
  editorialReviews EditorialReview[]
}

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

Also add `editorialReviews EditorialReview[]` to `model User`.

### Transition validation (`packages/validators/src/schemas/blog.ts`)

```ts
export const transitionSchema = z.object({
  action: z.enum(['submit', 'approve', 'request_changes', 'reject']),
  version: z.coerce.number().int().nonnegative(),
  note: z.string().max(2000).optional(),
});

export type TransitionInput = z.infer<typeof transitionSchema>;
```

### Winning repository — optimistic versioned CAS (`apps/api/src/modules/editorial/editorial.repository.ts`)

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

### Transition service (`apps/api/src/modules/editorial/editorial.service.ts`)

```ts
import type { BlogPostStatus } from '@prisma/client';
import type { TransitionInput } from '@lumora/validators';
import { editorialRepository } from './editorial.repository';
import { ConflictError, ForbiddenError, NotFoundError } from '@/utils/errors';

interface TransitionRule {
  from: BlogPostStatus[];
  to: BlogPostStatus;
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

type ServiceUser = { id: string; role: string };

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
      throw new ConflictError('This post was updated by another reviewer. Reload and retry.');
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

### Controller + routes (`apps/api/src/modules/editorial/`)

```ts
// editorial.controller.ts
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

```ts
// editorial.routes.ts (essential wiring)
import { Router } from 'express';
import { history, transition } from './editorial.controller';
import { authenticate } from '@/middleware/auth';
import { validate } from '@/middleware/validate';
import { paramsSchema, transitionSchema } from '@lumora/validators';

const router = Router();

router.post(
  '/posts/:id/transitions',
  authenticate,
  validate({ body: transitionSchema, params: paramsSchema }),
  transition,
);

router.get(
  '/posts/:id/reviews',
  authenticate,
  validate({ params: paramsSchema }),
  history,
);

export default router;
```

Mount in `apps/api/src/app.ts`:

```ts
import editorialRoutes from '@/modules/editorial/editorial.routes';
// ...
app.use(`${api}/editorial`, editorialRoutes);
```

<!-- RECORDING-REFERENCE:END -->

## License

MIT