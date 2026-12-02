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
   * GET /teams/v1/{teamId}/results, or MATCH_ID when it is set. undefined when there is none.
   */
  async pickMatch(): Promise<PickedMatch | undefined> {
    if (env.matchIdOverride) {
      const info = await this.getInfo(env.matchIdOverride);
      return {
        matchId: info.matchid,
        format: info.matchformat.toLowerCase() as FormatType,
        label: `${info.team1.teamname} vs ${info.team2.teamname}, ${info.matchdesc} (MATCH_ID override)`,
      };
    }
    const teamId = Number(env.team.id);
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
