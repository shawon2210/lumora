// Load the monorepo root .env for Prisma/seed commands.
//
// pnpm runs package scripts with the package directory as the cwd, so Prisma
// only looks for a .env inside packages/database. The app keeps a single root
// .env, so we load it here without overriding variables that are already set
// (e.g. Docker Compose injects DATABASE_URL directly).
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const rootEnv = resolve(here, '../../../.env');

if (existsSync(rootEnv) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnv);
}
