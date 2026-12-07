# Lumora Build & Verification Logs

**Branch:** `fix/editorial-approval-race-optimistic-cas`
**Commit:** `6625612` (plus this log commit)
**Generated:** 2026-12-07T13:49:28Z
**Environment:** macOS (darwin), Node v20.20.2, pnpm 12.26.0, turbo 2.10.4

All commands were run from the repository root. The raw, uncached (except where
noted) output is stored next to this file.

## Summary

| Check | Command | Result | Tasks | Time | Log |
| --- | --- | --- | --- | --- | --- |
| Build | `pnpm build --force` | PASS | 5/5 | 45.827s | [`build.log`](./build.log) |
| Lint | `pnpm lint --force` | PASS | 9/9 | 10.905s | [`lint.log`](./lint.log) |
| Typecheck | `pnpm typecheck --force` | PASS | 9/9 | 22.254s | [`typecheck.log`](./typecheck.log) |
| Tests | `CI=1 pnpm test --force` | PASS (34/34) | 5/5 | 10.283s | [`test.log`](./test.log) |
| Benchmark | `tsx` benchmark harness | PASS | — | — | [`benchmark.log`](./benchmark.log) |

## Build

`pnpm build --force` compiled all workspaces with a cold cache:

- `@lumora/shared`, `@lumora/ui`, `@lumora/validators` — `tsc -b`
- `@lumora/database` — Prisma client
- `@lumora/api` — `tsc`
- `@lumora/web` — `tsc -b && vite build` (2753 modules, Vite 6.4.3)

Only non-fatal warning: the web bundle has chunks larger than 500 kB
(`index-*.js` ≈ 773 kB / 237 kB gzip, `area-chart-*.js` ≈ 363 kB / 107 kB gzip).

## Verification

### Lint

ESLint passed with 0 errors across all 7 packages (9 turbo tasks).

### Typecheck

`tsc --noEmit` passed with 0 errors across all 7 packages (9 turbo tasks).

### Tests

```
Test Files  5 passed (5)
     Tests  34 passed (34)
  Duration  6.83s
```

API suites: `editorial-benchmark` (1), `editorial-race` (2),
`editorial-transition` (18), `jwt` (8), `password` (5). Web suite: 1 passed.

### Editorial concurrency benchmark

Reproduced with 8 concurrent reviewers and a 20 ms row-lock hold:

```
winner: optimistic-cas
pessimistic-row-lock   p95=175.69ms applied=1 raceFree=true  meetsP95=false
optimistic-cas         p95=1.05ms   applied=1 raceFree=true  meetsP95=true
```

The pessimistic `SELECT ... FOR UPDATE` strategy serializes reviewers and
misses the hard p95 target (< 50 ms). The optimistic compare-and-swap pipeline
stays race-free with exactly one applied decision and a p95 of ~1 ms, so
`optimistic-cas` is the selected architecture.
