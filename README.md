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



git status
git checkout -b fix/editorial-approval-concurrency
docker compose up -d postgres redis
docker compose ps

# Create the test directory/file if not present
mkdir -p apps/api/src/modules/posts/__tests__
touch apps/api/src/modules/posts/__tests__/approval-concurrency.spec.ts

# Run the baseline concurrency test once (no watch mode)
npx vitest run apps/api/src/modules/posts/__tests__/approval-concurrency.spec.ts

# Optional: inspect active PostgreSQL locks/queries during contention
docker compose exec postgres psql -U postgres -d lumora -c "SELECT pid, locktype, mode, granted, query FROM pg_locks JOIN pg_stat_activity USING (pid) WHERE datname = 'lumora';"

# Apply Prisma schema updates for version column and audit log
npx prisma migrate dev --name add_editorial_version_and_audit_log
npx prisma generate