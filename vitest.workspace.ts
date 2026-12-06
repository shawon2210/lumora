import { defineWorkspace } from 'vitest/config';

// Run each app's Vitest suite with its own environment/config.
export default defineWorkspace(['apps/api', 'apps/web']);
