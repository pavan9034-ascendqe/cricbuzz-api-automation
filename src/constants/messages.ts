/** Exact gateway / API texts, verified with real responses on 2 Dec 2026 (live API). */
export const MSG = {
  INVALID_API_KEY: 'Invalid API key. Go to https://docs.rapidapi.com/docs/keys-and-key-rotation for more info.',
  /** RapidAPI gateway answer for a route that does not exist (404, JSON). */
  ENDPOINT_NOT_FOUND: (path: string) => `Endpoint '${path}' does not exist`,
  NOT_OUT: 'not out',
  DID_NOT_BAT: '',
  MATCH_COMPLETE: 'Complete',
} as const;

export const HTTP = { OK: 200, NO_CONTENT: 204, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, TOO_MANY_REQUESTS: 429 } as const;

export const TAG = { SMOKE: '@smoke', REGRESSION: '@regression', NEGATIVE: '@negative' } as const;
