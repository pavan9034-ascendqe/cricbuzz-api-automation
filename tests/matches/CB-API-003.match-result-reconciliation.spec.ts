import { test, expect } from '../../src/fixtures';
import { env } from '../../config/environments';
import type { MatchInfo, Scorecard } from '../../src/api/models';
import { MSG, TAG } from '../../src/constants/messages';
import { pickMatchStep } from '../../src/fixtures/steps';

/**
 * CB-API-003 - The result shown by the API must follow from the scores: match info, scorecard
 * and the toss must tell the same story. Also checks the recent-matches list is usable.
 * Requirement: CB-REQ-MAT-01
 */
test.describe('CB-API-003 Matches', () => {
  test(`CB-API-003 Result, margin and toss of the latest completed match are consistent across match info and scorecard ${TAG.REGRESSION}`, async ({ matches }) => {
    let info: MatchInfo;
    let sc: Scorecard;
    let result: { winner: string; margin: string };
    const { matchId } = await pickMatchStep(matches);

    await test.step(`Fetch match info: completed, and ${env.team.name} (team id ${env.team.id}) is one of the two teams`, async () => {
      info = await matches.getInfo(matchId);
      expect(info.state).toBe(MSG.MATCH_COMPLETE);
      expect([info.team1.teamid, info.team2.teamid]).toContain(Number(env.team.id));
      expect(info.team1.teamid).not.toBe(info.team2.teamid);
    });

    await test.step('Fetch the scorecard: each of the two teams batted exactly once, and only those teams batted', async () => {
      sc = await matches.getScorecard(matchId);
      const batted = sc.scorecard.map((i) => i.batteamname).sort();
      expect(batted).toEqual([info.team1.teamname, info.team2.teamname].sort());
      const shortNames = sc.scorecard.map((i) => i.batteamsname).sort();
      expect(shortNames).toEqual([info.team1.teamsname, info.team2.teamsname].sort());
    });

    await test.step('Work out the winner and margin from the scores (chasing side wins by wickets left, else by runs)', async () => {
      result = matches.resultFromScores(sc);
      expect(result.winner).not.toBe('tie');
      test.info().annotations.push({ type: 'Result from scores', description: `${result.winner} won by ${result.margin}` });
    });

    await test.step('The scorecard status states that winner and margin exactly', async () => {
      expect(sc.status).toBe(`${result.winner} won by ${result.margin}`);
    });

    await test.step('Match info shortstatus names the same winner by its short name', async () => {
      const winner = [info.team1, info.team2].find((t) => t.teamname === result.winner)!;
      expect(info.shortstatus).toBe(`${winner.teamsname} won`);
    });

    await test.step('The toss matches the batting order (a side that chose to bowl batted second, to bat batted first)', async () => {
      const toss = /^(.+) opt to (bat|bowl)$/.exec(info.tossstatus);
      expect(toss, `tossstatus "${info.tossstatus}"`).not.toBeNull();
      const [, tossWinner, choice] = toss!;
      const battedFirst = sc.scorecard[0].batteamname;
      expect(choice === 'bat' ? battedFirst === tossWinner : battedFirst !== tossWinner, `${tossWinner} chose to ${choice}; ${battedFirst} batted first`).toBe(true);
      // Known quirk: for a completed match, `status` holds the toss text for some matches and the result for others; shortstatus is reliable
      test.info().annotations.push({ type: 'Match info status', description: `status = "${info.status}"; shortstatus = "${info.shortstatus}"; tossstatus = "${info.tossstatus}"` });
    });

    await test.step('Recent matches list: valid contract, advert entries skipped, every match has teams, format and state', async () => {
      const list = await matches.getList('recent');
      const all = matches.matchesIn(list);
      expect(all.length).toBeGreaterThan(0);
      for (const m of all) {
        expect(m.matchInfo.team1.teamId).not.toBe(m.matchInfo.team2.teamId);
        expect(['TEST', 'ODI', 'T20']).toContain(m.matchInfo.matchFormat.toUpperCase());
        expect(m.matchInfo.state.length).toBeGreaterThan(0);
      }
      const ours = all.find((m) => m.matchInfo.matchId === matchId);
      if (ours) expect([ours.matchInfo.team1.teamName, ours.matchInfo.team2.teamName].sort()).toEqual([info.team1.teamname, info.team2.teamname].sort());
    });
  });
});
