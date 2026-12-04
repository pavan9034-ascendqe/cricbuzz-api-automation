/** Response models, matching cricbuzz-api-specification.json (verified with real responses, 2 Dec 2026). */

export type FormatType = 'test' | 'odi' | 't20';
export type RankingCategory = 'batsmen' | 'bowlers' | 'allrounders' | 'teams';

/** /stats/v1/rankings/{category}: every value is a STRING. */
export interface RankingEntry {
  id: string;
  rank: string;
  name: string;
  country: string;
  countryId: string;
  rating: string;
  points: string;
  lastUpdatedOn: string;
  trend: string;
  faceImageId: string;
}
export interface Rankings {
  rank: RankingEntry[];
}

/** /mcenter/v1/{matchId}/hscard: lowercase keys, numeric ids. */
export interface Batter {
  id: number;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strkrate: string;
  /** "" = did not bat, "not out" = batted and not dismissed. */
  outdec: string;
  iscaptain: boolean;
  iskeeper: boolean;
}
export interface Bowler {
  id: number;
  name: string;
  /** Cricket notation as a string: "10", "0.4". */
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
  /** QUIRK: overs x 10, not real balls. Do not use. */
  balls: number;
}
export interface Extras {
  legbyes: number;
  byes: number;
  wides: number;
  noballs: number;
  penalty: number;
  total: number;
}
export interface Innings {
  inningsid: number;
  batteamname: string;
  batteamsname: string;
  score: number;
  wickets: number;
  /** Cricket notation as a number: 41.4 = 41 overs and 4 balls. */
  overs: number;
  batsman: Batter[];
  bowler: Bowler[];
  extras: Extras;
  fow: { fow: { batsmanid: number; batsmanname: string; overnbr: number; runs: number }[] };
  partnership: { partnership: { bat1id: number; bat1runs: number; bat2id: number; bat2runs: number; totalruns: number }[] };
}
export interface Scorecard {
  scorecard: Innings[];
  ismatchcomplete: boolean;
  status: string;
}

/** /mcenter/v1/{matchId}: flat object, lowercase keys. */
export interface MatchTeam {
  teamid: number;
  teamname: string;
  teamsname: string;
}
export interface MatchOfficial {
  id: number;
  name: string;
  country: string;
}
export interface MatchVenue {
  ground: string;
  city: string;
  country: string;
  timezone: string;
}
export interface MatchInfo {
  matchid: number;
  matchdesc: string;
  matchformat: string;
  matchtype: string;
  seriesname: string;
  state: string;
  /** Unix timestamps in milliseconds. */
  seriesstartdt: number;
  startdate: number;
  enddate: number;
  seriesenddt: number;
  /** QUIRK: can hold the toss text for a completed match. */
  status: string;
  shortstatus: string;
  tossstatus: string;
  team1: MatchTeam;
  team2: MatchTeam;
  umpire1: MatchOfficial;
  umpire2: MatchOfficial;
  umpire3: MatchOfficial;
  referee: MatchOfficial;
  venueinfo: MatchVenue;
  appindex: { weburl: string; seotitle: string };
}

/** /matches/v1/{type}: camelCase keys. */
export interface MatchListInnings {
  runs: number;
  overs: number;
  wickets: number;
  inningsId?: number;
  isDeclared?: boolean;
}
export interface MatchListTeamScore {
  inngs1?: MatchListInnings;
  inngs2?: MatchListInnings;
}
export interface ListMatch {
  matchInfo: {
    matchId: number;
    seriesId: number;
    seriesName?: string;
    matchDesc: string;
    matchFormat: string;
    state: string;
    status: string;
    /** Unix time in ms, as a string. */
    startDate: string;
    /** Unix time in ms, as a string. */
    endDate: string;
    team1: { teamId: number; teamName: string; teamSName: string };
    team2: { teamId: number; teamName: string; teamSName: string };
  };
  matchScore?: {
    team1Score?: MatchListTeamScore;
    team2Score?: MatchListTeamScore;
  };
}
export interface MatchList {
  filters: { matchType: string[] };
  typeMatches: { matchType: string; seriesMatches: ({ seriesAdWrapper: { seriesId: number; seriesName: string; matches: ListMatch[] } } | { ad: unknown })[] }[];
}

/**
 * /teams/v1/{teamId}/results: the team's recent results, grouped by series (not sorted by date).
 * Entries are series groups or adverts ({"adDetail": …}). Can contain non-standard events
 * (e.g. Hong Kong Sixes, marked matchFormat "T20").
 */
export interface TeamResults {
  teamMatchesData: ({ matchDetailsMap: { key: string; seriesId: number; match: ListMatch[] } } | { adDetail: unknown })[];
}

/** /stats/v1/player/search */
export interface PlayerSearch {
  player: { id: string; name: string; teamName: string; faceImageId: number; dob: string }[];
  category: string;
}

export interface GatewayMessage {
  message: string;
}
