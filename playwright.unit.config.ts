import { defineConfig } from '@playwright/test';

// Pure-logic specs that live beside their code (src/gauntlet/*.spec.ts): no
// browser, no Go server, no Vite. Same runner as e2e/run-record.spec.ts, so no new dependency.
export default defineConfig({
  testDir: 'src',
  testMatch: '**/*.spec.ts',
  reporter: 'list',
});
