import { test, expect } from '../../src/fixtures';
import { env } from '../../config/environments';
import { verify } from '../../src/assertions/ApiAssert';
import { HTTP, MSG, TAG } from '../../src/constants/messages';
import { gatewayMessageSchema, matchInfoSchema } from '../../src/schemas';

/**
 * CB-API-005 - Error handling: a request without a key is refused by the RapidAPI gateway
 * with 401 and a fixed JSON message, and an unknown ranking category returns 204 with an empty body
 * (until 2 Dec 2026 it returned a plain-text 404 "404 page not found").
 * Requirement: CB-REQ-ERR-01
 */
test.describe('CB-API-005 Errors', () => {
  test(`CB-API-005 Missing API key returns 401 and an unknown ranking category returns 204 with no content, while the same requests with a key succeed ${TAG.NEGATIVE} ${TAG.REGRESSION}`, async ({ api }) => {
    await test.step(`Control: match info with the key returns 200 and JSON (GET /mcenter/v1/${env.matchId})`, async () => {
      const res = await api.matches.info(env.matchId);
      verify(res).hasStatus(HTTP.OK).matchesSchema(matchInfoSchema).hasHeader('content-type', /json/);
    });

    await test.step('The same request without X-RapidAPI-Key returns 401 with the exact gateway message', async () => {
      const res = await api.matches.info(env.matchId, { withoutKey: true });
      verify(res).hasStatus(HTTP.UNAUTHORIZED).matchesSchema(gatewayMessageSchema).hasMessage(MSG.INVALID_API_KEY);
    });

    await test.step('The 401 response holds no match data (only "message")', async () => {
      const res = await api.matches.info(env.matchId, { withoutKey: true });
      expect(Object.keys(res.body as object)).toEqual(['message']);
      expect(JSON.stringify(res.body)).not.toContain(String(env.matchId));
    });

    await test.step('An unknown ranking category (GET /stats/v1/rankings/players?formatType=odi) returns 204 with an empty body and no ranking data', async () => {
      const res = await api.stats.rankings('players', 'odi');
      verify(res).hasStatus(HTTP.NO_CONTENT);
      expect(String(res.body ?? '').trim(), 'body is empty').toBe('');
    });

    await test.step('A valid ranking category with the key returns 200 (the empty 204 came from the category, not the route)', async () => {
      const res = await api.stats.rankings('batsmen', 'odi');
      verify(res).hasStatus(HTTP.OK);
      expect(Array.isArray(res.body.rank)).toBe(true);
    });
  });
});
