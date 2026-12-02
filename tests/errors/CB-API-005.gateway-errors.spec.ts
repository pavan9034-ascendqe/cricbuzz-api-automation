import { test, expect } from '../../src/fixtures';
import { verify } from '../../src/assertions/ApiAssert';
import { HTTP, MSG, TAG } from '../../src/constants/messages';
import { gatewayMessageSchema, matchInfoSchema } from '../../src/schemas';
import { pickMatchStep } from '../../src/fixtures/steps';

/**
 * CB-API-005 - Error handling: a request without a key is refused by the RapidAPI gateway
 * with 401 and a fixed JSON message, an unknown ranking category gets an empty 204
 * (behaviour seen since 2 Dec 2026; it used to be a plain-text 404), and an unknown route
 * gets a 404 JSON message from the gateway.
 * Requirement: CB-REQ-ERR-01
 */
test.describe('CB-API-005 Errors', () => {
  test(`CB-API-005 Missing API key returns 401, an unknown ranking category returns an empty 204 and an unknown route returns 404, while the same requests with a key succeed ${TAG.NEGATIVE} ${TAG.REGRESSION}`, async ({ api, matches }) => {
    const { matchId } = await pickMatchStep(matches);

    await test.step('Control: match info with the key returns 200 and JSON (GET /mcenter/v1/{matchId})', async () => {
      const res = await api.matches.info(matchId);
      verify(res).hasStatus(HTTP.OK).matchesSchema(matchInfoSchema).hasHeader('content-type', /json/);
    });

    await test.step('The same request without X-RapidAPI-Key returns 401 with the exact gateway message', async () => {
      const res = await api.matches.info(matchId, { withoutKey: true });
      verify(res).hasStatus(HTTP.UNAUTHORIZED).matchesSchema(gatewayMessageSchema).hasMessage(MSG.INVALID_API_KEY);
    });

    await test.step('The 401 response holds no match data (only "message")', async () => {
      const res = await api.matches.info(matchId, { withoutKey: true });
      expect(Object.keys(res.body as object)).toEqual(['message']);
      expect(JSON.stringify(res.body)).not.toContain(String(matchId));
    });

    await test.step('An unknown ranking category (GET /stats/v1/rankings/players?formatType=odi) returns 204 with an empty body (no rankings)', async () => {
      const res = await api.stats.rankings('players', 'odi');
      verify(res).hasStatus(HTTP.NO_CONTENT);
      expect(res.body, 'empty body').toBe('');
      test.info().annotations.push({ type: 'Known quirk', description: 'An unknown ranking category returns 204 with no body, not an error status (until about 2 Dec 2026 it was a plain-text 404)' });
    });

    await test.step('An unknown route (GET /stats/v1/rankingsx/batsmen?formatType=odi) returns 404 with the exact gateway message', async () => {
      const res = await api.raw.fetch('/stats/v1/rankingsx/batsmen', { query: { formatType: 'odi' } });
      verify(res).hasStatus(HTTP.NOT_FOUND).matchesSchema(gatewayMessageSchema).hasMessage(MSG.ENDPOINT_NOT_FOUND('/stats/v1/rankingsx/batsmen'));
    });

    await test.step('A valid ranking category with the key returns 200 (the empty answer came from the category, not the route)', async () => {
      const res = await api.stats.rankings('batsmen', 'odi');
      verify(res).hasStatus(HTTP.OK);
      expect(Array.isArray(res.body.rank)).toBe(true);
    });
  });
});
