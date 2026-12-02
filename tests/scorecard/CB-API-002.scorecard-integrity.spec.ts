import { test, expect } from '../../src/fixtures';
import type { MatchInfo, Scorecard } from '../../src/api/models';
import { TAG } from '../../src/constants/messages';
import { pickMatchStep } from '../../src/fixtures/steps';

/**
 * CB-API-002 - Every number in a completed match's scorecard must add up.
 * The match is picked at run time (latest completed ODI/T20I with a clear result), never hard-coded.
 * Requirement: CB-REQ-SCR-01
 */
test.describe('CB-API-002 Scorecard', () => {
  test(`CB-API-002 Scorecard totals, wickets, bowling figures and format limits add up for the latest completed match ${TAG.REGRESSION}`, async ({ matches }) => {
    let info: MatchInfo;
    let sc: Scorecard;
    const { matchId } = await pickMatchStep(matches);

    await test.step('Fetch the match info (GET /mcenter/v1/{matchId}) to learn the format', async () => {
      info = await matches.getInfo(matchId);
      expect(info.matchid).toBe(matchId);
    });

    await test.step('Fetch the scorecard (GET /mcenter/v1/{matchId}/hscard): complete, 2 innings', async () => {
      sc = await matches.getScorecard(matchId);
      expect(sc.ismatchcomplete).toBe(true);
      expect(sc.scorecard.length).toBeGreaterThanOrEqual(2);
    });

    await test.step('Each innings: batter runs + extras = team score, and the extras parts add up to the extras total', async () => {
      sc.scorecard.forEach((inn) => matches.expectRunsAddUp(inn));
    });

    await test.step('Each innings: dismissed batters = wickets = fall-of-wicket entries = bowler wickets (minus run-outs)', async () => {
      sc.scorecard.forEach((inn) => matches.expectWicketsAddUp(inn));
    });

    await test.step('Each innings: bowler runs = score - byes - leg-byes, and bowler overs add up to the innings overs', async () => {
      sc.scorecard.forEach((inn) => matches.expectBowlingAddsUp(inn));
    });

    await test.step('Each innings respects the format limits (ODI: 50 overs, 10 per bowler; T20: 20 and 4; at most 10 wickets)', async () => {
      sc.scorecard.forEach((inn) => matches.expectFormatLimits(inn, info.matchformat));
    });

    await test.step('Every batter\'s strike rate = runs x 100 / balls', async () => {
      sc.scorecard.forEach((inn) => matches.expectStrikeRates(inn));
    });

    await test.step('Each innings has exactly one captain and one wicket-keeper in its batting list', async () => {
      for (const inn of sc.scorecard) {
        expect(inn.batsman.filter((b) => b.iscaptain).length, `${inn.batteamname}: captains`).toBe(1);
        expect(inn.batsman.filter((b) => b.iskeeper).length, `${inn.batteamname}: wicket-keepers`).toBe(1);
      }
    });
  });
});
