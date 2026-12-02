import 'dotenv/config';

/**
 * All settings come from .env (see .env.example). The API key is read here and nowhere else.
 * Every run calls the real API on RapidAPI: there are no saved responses.
 */
export const env = {
  baseURL: process.env.CRICBUZZ_BASE_URI ?? 'https://cricbuzz-cricket.p.rapidapi.com',
  apiKey: process.env.CRICBUZZ_API_KEY ?? '',
  host: process.env.CRICBUZZ_HOST ?? 'cricbuzz-cricket.p.rapidapi.com',

  /**
   * Optional. Leave empty: the match under test is picked at run time (MatchService.pickMatch).
   * Set it only to debug one specific completed match.
   */
  matchIdOverride: process.env.MATCH_ID?.trim() || undefined,
  team: {
    name: process.env.TEAM_NAME ?? 'India',
    id: process.env.TEAM_ID ?? '2',
    shortName: process.env.TEAM_SHORT_NAME ?? 'IND',
  },
  topN: Number(process.env.TOP_N ?? 5),

  /** Response-time target (ms). A slow response is a warning, unless STRICT_SLA=true. */
  responseTimeSlaMs: Number(process.env.RESPONSE_TIME_SLA_MS ?? 8000),
  strictSla: process.env.STRICT_SLA === 'true',
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS ?? 60_000),
  testTimeoutMs: Number(process.env.TEST_TIMEOUT_MS ?? 300_000),
  workers: 1,
  maxRateLimitRetries: Number(process.env.MAX_RATE_LIMIT_RETRIES ?? 2),

  /** Stop the run before the plan's request quota is used up. */
  minQuotaRemaining: Number(process.env.MIN_QUOTA_REMAINING ?? 20),
} as const;

/** Kept for the shared ApiAssert helper. */
export const { responseTimeSlaMs } = env;
