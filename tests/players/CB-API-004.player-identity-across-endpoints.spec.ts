import { test, expect } from '../../src/fixtures';
import { env } from '../../config/environments';
import type { Batter, RankingEntry } from '../../src/api/models';
import { verify } from '../../src/assertions/ApiAssert';
import { HTTP, TAG } from '../../src/constants/messages';
import { playerSearchSchema } from '../../src/schemas';
import { surname } from '../../src/utils/cricket';
import { pickMatchStep } from '../../src/fixtures/steps';

/**
 * CB-API-004 - A player must have the same identity (id, name, country, picture) in the rankings,
 * the match scorecard and the player search, even though the three endpoints use different
 * field names and types (string ids vs number ids).
 * Requirement: CB-REQ-PLR-01
 */
test.describe('CB-API-004 Players', () => {
  test(`CB-API-004 ${env.team.name}'s ranked batsmen who played the latest completed match have the same identity in rankings, scorecard and search ${TAG.REGRESSION}`, async ({ api, rankings, matches }) => {
    let ranked: RankingEntry[];
    let xi: Batter[];
    let overlap: RankingEntry[];
    let star: RankingEntry;
    const { matchId, format } = await pickMatchStep(matches);

    await test.step(`Fetch the batsmen rankings of the match's format (ODI or T20) and keep every ${env.team.name} player`, async () => {
      ranked = (await rankings.fetch('batsmen', format)).filter((p) => p.country === env.team.name);
      expect(ranked.length, `${format.toUpperCase()}: ranked ${env.team.name} batsmen`).toBeGreaterThan(0);
    });

    await test.step(`Fetch the scorecard of the match and take ${env.team.name}'s batting list`, async () => {
      const sc = await matches.getScorecard(matchId);
      const inn = sc.scorecard.find((i) => i.batteamname === env.team.name);
      expect(inn, `${env.team.name} batted in match ${matchId}`).toBeDefined();
      xi = inn!.batsman;
      expect(xi.length).toBe(11);
    });

    await test.step('Ranked players who played the match: at least one, with the same id and name in both endpoints', async () => {
      overlap = ranked.filter((p) => xi.some((b) => String(b.id) === p.id));
      expect(overlap.length, 'ranked players in the batting list').toBeGreaterThan(0);
      for (const p of overlap) expect(xi.find((b) => String(b.id) === p.id)!.name).toBe(p.name);
      test.info().annotations.push({ type: 'Ranked players in the match', description: overlap.map((p) => `${p.name} (${format.toUpperCase()} rank ${p.rank})`).join(', ') });
    });

    await test.step('Take the best-ranked of them and search by surname (GET /stats/v1/player/search?plrN=<surname>)', async () => {
      star = overlap.sort((a, b) => Number(a.rank) - Number(b.rank))[0];
      const res = await api.players.search(surname(star.name));
      verify(res).hasStatus(HTTP.OK).matchesSchema(playerSearchSchema).respondsWithinSla();
      expect(res.body.category).toBe(surname(star.name));

      const hit = res.body.player.find((p) => p.id === star.id);
      expect(hit, `${star.name} (id ${star.id}) in the search results`).toBeDefined();
      expect(hit!.name).toBe(star.name);
      expect(hit!.teamName).toBe(env.team.name);
      // Same picture, though rankings send it as a string and search as a number
      expect(String(hit!.faceImageId)).toBe(star.faceImageId);

      // Search is a partial, case-insensitive name match: every result contains the text
      for (const p of res.body.player) expect(p.name.toLowerCase()).toContain(surname(star.name).toLowerCase());
      test.info().annotations.push({ type: 'Search', description: `"${surname(star.name)}" returned ${res.body.player.length} players; ${star.name} found with id ${star.id}` });
    });

    await test.step('In the scorecard, the best-ranked player batted (he has an entry with balls faced or a dismissal)', async () => {
      const b = xi.find((x) => String(x.id) === star.id)!;
      expect(b.balls > 0 || b.outdec !== '', `${b.name} batted`).toBe(true);
    });
  });
});
