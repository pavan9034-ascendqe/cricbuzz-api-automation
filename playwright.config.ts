import { defineConfig } from '@playwright/test';
import { env } from './config/environments';

/**
 * MODE=live (default) calls https://cricbuzz-cricket.p.rapidapi.com with the key from .env.
 * MODE=replay answers from fixtures/responses (no network, no quota).
 * MODE=record calls the live API and refreshes fixtures/responses.
 */
export default defineConfig({
  testDir: './tests',
  timeout: env.testTimeoutMs,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI && env.mode === 'live' ? 1 : 0,
  workers: env.workers,
  outputDir: 'reports/test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['junit', { outputFile: 'reports/junit/results.xml' }],
    ['json', { outputFile: 'reports/json/results.json' }],
  ],
  use: { baseURL: env.baseURL },
  projects: [{ name: env.mode }],
});
