import type { APIRequestContext } from '@playwright/test';
import { BaseApiClient, type RequestOptions } from '../core/BaseApiClient';
import type { ApiLogger } from '../core/ApiLogger';
import { ENDPOINTS } from '../constants/endpoints';
import type { FormatType, MatchInfo, MatchList, PlayerSearch, RankingCategory, Rankings, Scorecard, TeamResults } from './models';

export class StatsApi extends BaseApiClient {
  rankings(category: RankingCategory | string, formatType: FormatType, opts: { withoutKey?: boolean } = {}) {
    return this.get<Rankings>(ENDPOINTS.RANKINGS(category), { query: { formatType }, ...opts });
  }
}

export class MatchesApi extends BaseApiClient {
  scorecard(matchId: string | number) {
    return this.get<Scorecard>(ENDPOINTS.SCORECARD(matchId));
  }
  info(matchId: string | number, opts: { withoutKey?: boolean } = {}) {
    return this.get<MatchInfo>(ENDPOINTS.MATCH_INFO(matchId), opts);
  }
  list(type: 'live' | 'recent' | 'upcoming') {
    return this.get<MatchList>(ENDPOINTS.MATCHES(type));
  }
}

export class PlayersApi extends BaseApiClient {
  search(name: string) {
    return this.get<PlayerSearch>(ENDPOINTS.PLAYER_SEARCH, { query: { plrN: name } });
  }
}

export class TeamsApi extends BaseApiClient {
  results(teamId: string | number) {
    return this.get<TeamResults>(ENDPOINTS.TEAM_RESULTS(teamId));
  }
}

/** Any path, for negative tests (unknown routes). Tests still never call request.* directly. */
export class RawApi extends BaseApiClient {
  fetch<T = unknown>(path: string, opts: RequestOptions = {}) {
    return this.get<T>(path, opts);
  }
}

/** One object exposing every client, sharing the request context and logger. */
export class CricbuzzApi {
  readonly stats: StatsApi;
  readonly matches: MatchesApi;
  readonly players: PlayersApi;
  readonly teams: TeamsApi;
  readonly raw: RawApi;
  constructor(request: APIRequestContext, logger: ApiLogger) {
    this.stats = new StatsApi(request, logger);
    this.matches = new MatchesApi(request, logger);
    this.players = new PlayersApi(request, logger);
    this.teams = new TeamsApi(request, logger);
    this.raw = new RawApi(request, logger);
  }
}
