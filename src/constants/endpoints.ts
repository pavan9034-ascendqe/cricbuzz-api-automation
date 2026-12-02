export const ENDPOINTS = {
  RANKINGS: (category: string) => `/stats/v1/rankings/${category}`,
  SCORECARD: (matchId: string | number) => `/mcenter/v1/${matchId}/hscard`,
  MATCH_INFO: (matchId: string | number) => `/mcenter/v1/${matchId}`,
  MATCHES: (type: 'live' | 'recent' | 'upcoming') => `/matches/v1/${type}`,
  PLAYER_SEARCH: '/stats/v1/player/search',
  TEAM_RESULTS: (teamId: string | number) => `/teams/v1/${teamId}/results`,
} as const;
