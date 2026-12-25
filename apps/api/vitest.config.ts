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
