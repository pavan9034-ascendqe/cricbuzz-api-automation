import { test, expect } from '../../src/fixtures';
import type { Scorecard } from '../../src/api/models';
import { TAG } from '../../src/constants/messages';
import { pickMatchStep } from '../../src/fixtures/steps';

/**
 * CB-API-006 - Rebuild both innings from partnerships and fall-of-wicket data.
 * Always selects the latest qualifying live match, even when MATCH_ID is configured.
 * Requirement: CB-REQ-SCR-02
 */
test.describe('CB-API-006 Partnerships and fall of wickets', () => {
  test(`CB-API-006 Partnerships rebuild both innings of India's latest completed ODI or T20I ${TAG.REGRESSION}`, async ({ matches }) => {
    let sc: Scorecard;
    const { matchId } = await pickMatchStep(matches, true);

    await test.step('Fetch the selected match scorecard and verify the match is complete', async () => {
      sc = await matches.getScorecard(matchId);
      expect(sc.ismatchcomplete).toBe(true);
      expect(sc.scorecard.length).toBeGreaterThanOrEqual(2);
    });

    await test.step('Rebuild each innings from partnerships and reconcile falls of wicket and batter runs', async () => {
      sc.scorecard.forEach((innings) => matches.expectPartnershipsRebuild(innings));
    });
  });
});
