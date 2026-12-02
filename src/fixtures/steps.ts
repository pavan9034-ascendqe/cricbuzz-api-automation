import { env } from '../../config/environments';
import type { MatchService, PickedMatch } from '../services/MatchService';
import { test } from './index';

/** Same text in every test that needs a match, and in the workbook. */
export const PICK_MATCH_STEP = `Pick the match: ${env.team.name}'s latest completed ODI or T20I with a clear result (GET /teams/v1/${env.team.id}/results)`;

/**
 * First step of every match-based test. Matches are never hard-coded: the latest usable match
 * is picked from the live results each run. With none available the test is skipped (a data gap,
 * not a defect), and the reason is shown in the report.
 */
export async function pickMatchStep(matches: MatchService): Promise<PickedMatch> {
  return test.step(PICK_MATCH_STEP, async () => {
    const match = await matches.pickMatch();
    test.skip(!match, `No completed ${env.team.name} ODI or T20I with a clear result in GET /teams/v1/${env.team.id}/results`);
    test.info().annotations.push({ type: 'Match under test', description: `${match!.matchId}: ${match!.label}` });
    return match!;
  });
}
