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

## License

MIT


############editorial-race,test.ts

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { prisma } from '@lumora/database';
import { performance } from 'node:perf_hooks';

const REVIEWER_COUNT = 8;
const ROUNDS = 10;
const WARMUP_ROUNDS = 2;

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
return { reviewers, post };
}

async function baselineApprove(postId: string, reviewerId: string): Promise<Decision> {
const started = performance.now();
const post = await prisma.blogPost.findUnique({
where: { id: postId },
select: { status: true },
});
if (post?.status !== 'DRAFT') {
return { applied: false, ms: performance.now() - started };
}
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

beforeAll(async () => {
await prisma.$connect();
});

beforeEach(async () => {
await prisma.auditLog.deleteMany();
await prisma.notification.deleteMany();
await prisma.blogPost.deleteMany();
await prisma.user.deleteMany();
});

afterAll(async () => {
await prisma.$disconnect();
});

describe('editorial approval — race reproduction', () => {
it('baseline unlocked read-modify-write applies more than one decision', async () => {
for (let w = 0; w < WARMUP_ROUNDS; w += 1) {
const { reviewers, post } = await seedPost();
await Promise.all(reviewers.map((r) => baselineApprove(post.id, r.id)));
}

const winners: number[] = [];
const samples: number[] = [];

for (let r = 0; r < ROUNDS; r += 1) {
const { reviewers, post } = await seedPost();
const decisions = await Promise.all(
reviewers.map((rev) => baselineApprove(post.id, rev.id)),
);
winners.push(decisions.filter((d) => d.applied).length);
samples.push(...decisions.map((d) => d.ms));
}

const totalApplied = winners.reduce((a, b) => a + b, 0);
const maxWinners = Math.max(...winners);
console.log(
`[baseline] winners/round: ${winners.join(', ')} | p95=${round(p95(samples))}ms`,
);

expect(totalApplied).toBeGreaterThan(winners.length);
expect(maxWinners).toBeGreaterThan(1);
}, 60_000);
});


#######editorial-transitions.test.ts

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


