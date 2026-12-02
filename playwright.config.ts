import { defineConfig } from '@playwright/test';
import { env } from './config/environments';

/**
 * Every run calls the live API (https://cricbuzz-cricket.p.rapidapi.com) with the key from .env.
 * No browser is used: `npx playwright install` is not needed.
 */
export default defineConfig({
  testDir: './tests',
  timeout: env.testTimeoutMs,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: env.workers,
  outputDir: 'reports/test-results',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['junit', { outputFile: 'reports/junit/results.xml' }],
    ['json', { outputFile: 'reports/json/results.json' }],
  ],
  use: { baseURL: env.baseURL },
  projects: [{ name: 'live' }],
});
