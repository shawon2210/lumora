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

# Generate Prisma client and sync the database schema
pnpm db:generate
pnpm db:push

# Seed demo users, posts, tags, and settings
pnpm db:seed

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
docker compose -f docker/docker-compose.yml up -d --build

# API: http://localhost:4000
# API docs: http://localhost:4000/api-docs
# Web: http://localhost:5173

# Ports 5432, 4000, and 5173 must be free before starting the Docker stack.
# For a local development database instead, run: pnpm db:push && pnpm db:seed
```

## Environment Variables

Required in `.env`:
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_ACCESS_SECRET` - JWT signing secret (32+ chars)
- `JWT_REFRESH_SECRET` - Refresh token secret (32+ chars)

Optional in `.env` (features degrade gracefully when unset):
- `REDIS_URL` - Redis connection string (defaults to `redis://localhost:6379`)
- `RESEND_API_KEY` - Email service API key (emails are logged instead)
- `CLOUDINARY_*` - Media storage credentials (media is stored locally)
- `GOOGLE_*` / `GITHUB_*` - OAuth credentials (OAuth endpoints report as disabled)

## Security Features

- ✅ httpOnly cookies for refresh tokens
- ✅ CSRF protection (double-submit cookie pattern)
- ✅ Security headers (CSP, HSTS, X-Frame-Options)
- ✅ Rate limiting
- ✅ RBAC authorization
- ✅ Input validation (Zod)

## License

MIT

## Demo Accounts

After `pnpm db:seed`, these accounts are available:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@lumora.app` | `Admin123!` |
| Moderator | `moderator@lumora.app` | `Moderator123!` |
| User | `user@lumora.app` | `User123!` |

## Editorial Workflow

1. A signed-in user creates a post (`POST /api/v1/blog/posts`).
2. The author submits it for review (`POST /api/v1/blog/posts/:id/submit-for-review`) → `IN_REVIEW`.
3. A moderator/admin approves, requests changes, or rejects it (`POST /api/v1/blog/posts/:id/decision`).
4. Approved posts become `PUBLISHED`; rejected posts become `ARCHIVED`.
5. Every transition is version-checked (optimistic concurrency) and recorded in `EditorialReview` and `AuditLog`.

## Password Reset (Development)

With `RESEND_API_KEY` unset, no real email is sent. Instead, the API prints the
reset link to its console:

```text
[EMAIL] Password reset link for user@lumora.app: http://localhost:5173/reset-password?token=...
```

Open that link (or paste the token at `/reset-password`) to complete the flow.

## Verifying Everything

```bash
pnpm lint         # ESLint
pnpm typecheck    # TypeScript
pnpm test         # Vitest (35 tests)
pnpm build        # Production build
```

Interactive API docs: http://localhost:4000/api-docs