import { test, expect } from '../../src/fixtures';
import { TAG } from '../../src/constants/messages';
import { isValidUnixMilliseconds, recentListOversToBalls } from '../../src/utils/cricket';
import type { ListMatch, MatchListInnings } from '../../src/api/models';

const REQUIRED_GROUPS = ['International', 'League', 'Domestic', 'Women'];
const MAX_OVERS: Record<string, number> = { ODI: 50, T20: 20 };

/**
 * CB-API-010 - Recent matches list entries are unique, well-formed, and within score format limits.
 * Requirement: CB-REQ-MAT-03
 */
test.describe('CB-API-010 Recent matches data quality', () => {
  test(`CB-API-010 Recent matches have consistent metadata and format-valid scores ${TAG.REGRESSION}`, async ({ matches }) => {
    let list: Awaited<ReturnType<typeof matches.getList>>;
    let matchEntries: { seriesId: number; match: ListMatch }[];

    await test.step('Fetch recent matches and confirm all required match-type filters are present', async () => {
      list = await matches.getList('recent');
      expect(list.filters.matchType).toEqual(expect.arrayContaining(REQUIRED_GROUPS));
      expect(list.typeMatches.length).toBeGreaterThan(0);
      for (const group of list.typeMatches) {
        expect(list.filters.matchType).toContain(group.matchType);
      }
    });

    await test.step('Skip adverts and confirm matches exist, series ids agree, and match ids are unique', async () => {
      matchEntries = list.typeMatches.flatMap((group) =>
        group.seriesMatches.flatMap((entry) =>
          'seriesAdWrapper' in entry
            ? entry.seriesAdWrapper.matches.map((match) => ({ seriesId: entry.seriesAdWrapper.seriesId, match }))
            : [],
        ),
      );
      expect(matchEntries.length).toBeGreaterThan(0);

      const ids = matchEntries.map(({ match }) => match.matchInfo.matchId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const { seriesId, match } of matchEntries) {
        expect(match.matchInfo.seriesId).toBe(seriesId);
      }
    });

    await test.step('Confirm every match has distinct teams and valid start/end millisecond dates', async () => {
      for (const { match } of matchEntries) {
        const info = match.matchInfo;
        expect(info.team1.teamId).not.toBe(info.team2.teamId);
        expect(info.startDate).toMatch(/^\d+$/);
        expect(info.endDate).toMatch(/^\d+$/);
        expect(isValidUnixMilliseconds(info.startDate)).toBe(true);
        expect(isValidUnixMilliseconds(info.endDate)).toBe(true);
        expect(Number(info.startDate)).toBeLessThanOrEqual(Number(info.endDate));
        expect(Number.isNaN(new Date(Number(info.startDate)).getTime())).toBe(false);
        expect(Number.isNaN(new Date(Number(info.endDate)).getTime())).toBe(false);
      }
    });

    await test.step('Confirm every match uses a known format and completed matches have result text', async () => {
      for (const { match } of matchEntries) {
        const info = match.matchInfo;
        expect(['TEST', 'ODI', 'T20']).toContain(info.matchFormat.toUpperCase());
        if (info.state === 'Complete') expect(info.status.trim().length).toBeGreaterThan(0);
      }
    });

    await test.step('Confirm all available innings scores respect cricket format limits, including list .6 overs', async () => {
      for (const { match } of matchEntries) {
        const format = match.matchInfo.matchFormat.toUpperCase();
        const scores = match.matchScore;
        if (!scores) continue;

        for (const teamScore of [scores.team1Score, scores.team2Score]) {
          if (!teamScore) continue;
          const innings = [teamScore.inngs1, teamScore.inngs2].filter((score): score is MatchListInnings => score !== undefined);
          expect(innings.length).toBeLessThanOrEqual(format === 'TEST' ? 2 : 1);

          for (const score of innings) {
            expect(score.runs).toBeGreaterThanOrEqual(0);
            expect(score.wickets).toBeLessThanOrEqual(10);
            expect(recentListOversToBalls(score.overs)).toBeGreaterThanOrEqual(0);
            if (MAX_OVERS[format] !== undefined) {
              expect(recentListOversToBalls(score.overs)).toBeLessThanOrEqual(MAX_OVERS[format] * 6);
            }
          }
        }
      }
    });
  });
});
