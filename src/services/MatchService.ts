import { expect } from '@playwright/test';
import type { CricbuzzApi } from '../api/clients';
import { env } from '../../config/environments';
import type { FormatType, Innings, ListMatch, MatchInfo, MatchList, Scorecard, TeamResults } from '../api/models';
import { verify } from '../assertions/ApiAssert';
import { HTTP, MSG } from '../constants/messages';
import { matchInfoSchema, matchListSchema, scorecardSchema, teamResultsSchema } from '../schemas';
import { isDismissed, isRunOut, oversToBalls, strikeRate } from '../utils/cricket';

/** The match a test runs against, picked at run time. */
export interface PickedMatch {
  matchId: number;
  /** Rankings format of the match: 'odi' or 't20'. */
  format: FormatType;
  /** e.g. "India vs New Zealand, 5th ODI (India won by 22 runs), 2026-11-15". */
  label: string;
}

/** A clear result of a limited-overs match: "<team> won by <n> runs|run|wkts|wkt", nothing after it (no DLS note). */
const CLEAR_RESULT = /^.+ won by \d+ (runs?|wkts?)$/;
/** A numbered international ("5th ODI", "2nd T20I"): leaves out events such as Hong Kong Sixes, marked "T20". */
const INTERNATIONAL_DESC = /\b(ODI|T20I)\b/;

/** Business logic for match info, scorecards and match lists. */
export class MatchService {
  constructor(private readonly api: CricbuzzApi) {}

  async getTeamResults(teamId: string | number): Promise<TeamResults> {
    const res = await this.api.teams.results(teamId);
    verify(res).hasStatus(HTTP.OK).matchesSchema(teamResultsSchema).respondsWithinSla();
    return res.body;
  }

  /** Every real match in the team's results (adverts skipped), newest first by start date. */
  resultsIn(results: TeamResults): ListMatch[] {
    return results.teamMatchesData
      .flatMap((e) => ('matchDetailsMap' in e ? e.matchDetailsMap.match : []))
      .sort((a, b) => Number(b.matchInfo.startDate) - Number(a.matchInfo.startDate));
  }

  /** Completed ODI or T20I of the team with a clear result (no draw, tie, no result, abandoned or DLS). */
  isUsableMatch(m: ListMatch, teamId: number): boolean {
    const i = m.matchInfo;
    return (
      i.state === MSG.MATCH_COMPLETE &&
      ['ODI', 'T20'].includes(i.matchFormat.toUpperCase()) &&
      INTERNATIONAL_DESC.test(i.matchDesc) &&
      CLEAR_RESULT.test(i.status.trim()) &&
      (i.team1.teamId === teamId || i.team2.teamId === teamId)
    );
  }

  /**
   * The match under test: the team's latest usable match (see isUsableMatch) from
   * GET /teams/v1/{teamId}/results. By default, MATCH_ID can override it; latestOnly disables that override.
   */
  async pickMatch(latestOnly = false): Promise<PickedMatch | undefined> {
    if (!latestOnly && env.matchIdOverride) {
      const info = await this.getInfo(env.matchIdOverride);
      return {
        matchId: info.matchid,
        format: info.matchformat.toLowerCase() as FormatType,
        label: `${info.team1.teamname} vs ${info.team2.teamname}, ${info.matchdesc} (MATCH_ID override)`,
      };
    }
    const teamId = latestOnly ? 2 : Number(env.team.id);
    const m = this.resultsIn(await this.getTeamResults(teamId)).find((x) => this.isUsableMatch(x, teamId));
    if (!m) return undefined;
    const i = m.matchInfo;
    const date = new Date(Number(i.startDate)).toISOString().slice(0, 10);
    return {
      matchId: i.matchId,
      format: i.matchFormat.toLowerCase() as FormatType,
      label: `${i.team1.teamName} vs ${i.team2.teamName}, ${i.matchDesc} (${i.status.trim()}), ${date}`,
    };
  }

  async getInfo(matchId: string | number): Promise<MatchInfo> {
    const res = await this.api.matches.info(matchId);
    verify(res).hasStatus(HTTP.OK).matchesSchema(matchInfoSchema).respondsWithinSla();
    return res.body;
  }

  async getScorecard(matchId: string | number): Promise<Scorecard> {
    const res = await this.api.matches.scorecard(matchId);
    verify(res).hasStatus(HTTP.OK).matchesSchema(scorecardSchema).respondsWithinSla();
    return res.body;
  }

  async getList(type: 'live' | 'recent' | 'upcoming'): Promise<MatchList> {
    const res = await this.api.matches.list(type);
    verify(res).hasStatus(HTTP.OK).matchesSchema(matchListSchema).respondsWithinSla();
    return res.body;
  }

  /** Every real match in a list, skipping advert entries ({"ad": …}). */
  matchesIn(list: MatchList): ListMatch[] {
    return list.typeMatches.flatMap((t) =>
      t.seriesMatches.flatMap((s) => ('seriesAdWrapper' in s ? s.seriesAdWrapper.matches : [])),
    );
  }

  /** Each innings: batter runs + extras = score, and the extras add up. */
  expectRunsAddUp(inn: Innings): void {
    const label = `Innings ${inn.inningsid} (${inn.batteamname})`;
    const batterRuns = inn.batsman.reduce((s, b) => s + b.runs, 0);
    expect(batterRuns + inn.extras.total, `${label}: batter runs ${batterRuns} + extras ${inn.extras.total}`).toBe(inn.score);
    const e = inn.extras;
    expect(e.legbyes + e.byes + e.wides + e.noballs + e.penalty, `${label}: extras parts`).toBe(e.total);
  }

  /** Rebuild one innings from its partnerships and reconcile each fall of wicket and batter's runs. */
  expectPartnershipsRebuild(inn: Innings): void {
    const label = `Innings ${inn.inningsid} (${inn.batteamname})`;
    const partnerships = inn.partnership.partnership;
    const fow = inn.fow.fow;
    const expectedPartnerships = inn.wickets === 10 ? 10 : inn.wickets + 1;
    expect(partnerships.length, `${label}: partnerships vs wickets`).toBe(expectedPartnerships);
    expect(partnerships.reduce((sum, partnership) => sum + partnership.totalruns, 0), `${label}: partnership runs vs innings score`).toBe(inn.score);

    let cumulativeRuns = 0;
    partnerships.forEach((partnership, index) => {
      expect(partnership.bat1runs + partnership.bat2runs, `${label}: partnership ${index + 1} batter runs <= total`).toBeLessThanOrEqual(partnership.totalruns);
      cumulativeRuns += partnership.totalruns;
      if (index < fow.length) {
        expect(cumulativeRuns, `${label}: cumulative total at wicket ${index + 1}`).toBe(fow[index].runs);
        expect([partnership.bat1id, partnership.bat2id], `${label}: wicket ${index + 1} batter participated in partnership`).toContain(fow[index].batsmanid);
      }
    });

    const reconstructedRuns = new Map<number, number>();
    for (const partnership of partnerships) {
      reconstructedRuns.set(partnership.bat1id, (reconstructedRuns.get(partnership.bat1id) ?? 0) + partnership.bat1runs);
      reconstructedRuns.set(partnership.bat2id, (reconstructedRuns.get(partnership.bat2id) ?? 0) + partnership.bat2runs);
    }
    inn.batsman.forEach((batter) =>
      expect(reconstructedRuns.get(batter.id) ?? 0, `${label}: ${batter.name} partnership runs vs scorecard`).toBe(batter.runs),
    );

    for (let index = 1; index < fow.length; index++) {
      expect(fow[index].runs, `${label}: fall-of-wicket runs do not decrease`).toBeGreaterThanOrEqual(fow[index - 1].runs);
      expect(fow[index].overnbr, `${label}: fall-of-wicket over does not decrease`).toBeGreaterThanOrEqual(fow[index - 1].overnbr);
    }
  }

  /** Dismissed batters = wickets = fall-of-wicket entries; bowler wickets = wickets minus run-outs. */
  expectWicketsAddUp(inn: Innings): void {
    const label = `Innings ${inn.inningsid} (${inn.batteamname})`;
    const dismissed = inn.batsman.filter((b) => isDismissed(b.outdec));
    const runOuts = dismissed.filter((b) => isRunOut(b.outdec)).length;
    expect(dismissed.length, `${label}: dismissed batters vs wickets`).toBe(inn.wickets);
    expect(inn.fow.fow.length, `${label}: fall-of-wicket entries vs wickets`).toBe(inn.wickets);
    expect(inn.bowler.reduce((s, b) => s + b.wickets, 0), `${label}: bowler wickets vs wickets - run-outs`).toBe(inn.wickets - runOuts);
    const dismissedIds = new Set(dismissed.map((b) => b.id));
    inn.fow.fow.forEach((f) => expect(dismissedIds.has(f.batsmanid), `${label}: fow batter ${f.batsmanname} is dismissed`).toBe(true));
  }

  /** Bowler runs = score - byes - leg-byes; bowler balls (from overs) = innings balls. */
  expectBowlingAddsUp(inn: Innings): void {
    const label = `Innings ${inn.inningsid} (${inn.batteamname})`;
    expect(inn.bowler.reduce((s, b) => s + b.runs, 0), `${label}: bowler runs`).toBe(inn.score - inn.extras.byes - inn.extras.legbyes);
    expect(inn.bowler.reduce((s, b) => s + oversToBalls(b.overs), 0), `${label}: bowler overs vs innings overs`).toBe(oversToBalls(inn.overs));
  }

  /** Format limits: ODI = 50 overs per innings, 10 per bowler; T20 = 20 and 4. */
  expectFormatLimits(inn: Innings, matchFormat: string): void {
    const limits: Record<string, { innings: number; bowler: number }> = { ODI: { innings: 50, bowler: 10 }, T20: { innings: 20, bowler: 4 } };
    const l = limits[matchFormat.toUpperCase()];
    if (!l) return; // Test matches have no over limits
    expect(oversToBalls(inn.overs), `Innings ${inn.inningsid}: max ${l.innings} overs`).toBeLessThanOrEqual(l.innings * 6);
    inn.bowler.forEach((b) => expect(oversToBalls(b.overs), `${b.name}: max ${l.bowler} overs`).toBeLessThanOrEqual(l.bowler * 6));
    expect(inn.wickets).toBeLessThanOrEqual(10);
  }

  /** Strike rate of every batter matches runs*100/balls. */
  expectStrikeRates(inn: Innings): void {
    inn.batsman.forEach((b) =>
      expect(Number(b.strkrate), `${b.name}: strike rate for ${b.runs} off ${b.balls}`).toBeCloseTo(strikeRate(b.runs, b.balls), 2),
    );
  }

  /** Winner and margin worked out from the two innings of a limited-overs match. */
  resultFromScores(sc: Scorecard): { winner: string; margin: string } {
    const [first, second] = sc.scorecard;
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`; // the API writes "1 wkt", "1 run"
    if (second.score > first.score) return { winner: second.batteamname, margin: plural(10 - second.wickets, 'wkt') };
    if (first.score > second.score) return { winner: first.batteamname, margin: plural(first.score - second.score, 'run') };
    return { winner: 'tie', margin: '' };
  }
}
