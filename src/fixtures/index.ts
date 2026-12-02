import { test as base, expect } from '@playwright/test';
import { CricbuzzApi } from '../api/clients';
import { ApiLogger } from '../core/ApiLogger';
import { MatchService } from '../services/MatchService';
import { RankingService } from '../services/RankingService';

interface Fixtures {
  logger: ApiLogger;
  api: CricbuzzApi;
  rankings: RankingService;
  matches: MatchService;
}

/**
 * Dependency injection: logger -> api clients -> services.
 * The API log (every request/response of the test) is attached to the HTML report.
 * The API is read-only, so there is nothing to clean up.
 */
export const test = base.extend<Fixtures>({
  logger: async ({}, use, testInfo) => {
    const logger = new ApiLogger();
    await use(logger);
    await testInfo.attach('api-log.json', { body: logger.toJSON(), contentType: 'application/json' });
  },
  api: async ({ request, logger }, use) => use(new CricbuzzApi(request, logger)),
  rankings: async ({ api }, use) => use(new RankingService(api)),
  matches: async ({ api }, use) => use(new MatchService(api)),
});

export { expect };
