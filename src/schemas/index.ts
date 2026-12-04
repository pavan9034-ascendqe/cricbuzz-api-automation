/**
 * Response contracts, taken from cricbuzz-api-specification.json (verified with real responses).
 * Only the fields the tests rely on are required; extra fields are allowed, because the
 * provider adds fields over time.
 */
const NUMSTR = { type: 'string', pattern: '^[0-9]+$' } as const;
const STR = { type: 'string' } as const;
const INT = { type: 'integer' } as const;
const NUM = { type: 'number' } as const;
const BOOL = { type: 'boolean' } as const;

export const rankingsSchema = {
  type: 'object',
  required: ['rank'],
  properties: {
    rank: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'rank', 'name', 'country', 'countryId', 'rating', 'points', 'lastUpdatedOn', 'trend', 'faceImageId'],
        additionalProperties: false,
        properties: {
          id: NUMSTR, rank: NUMSTR, name: STR, country: STR, countryId: NUMSTR, rating: NUMSTR, points: NUMSTR,
          lastUpdatedOn: { type: 'string', format: 'date' }, trend: { type: 'string', enum: ['Up', 'Down', 'Flat'] }, faceImageId: NUMSTR,
          difference: { type: 'integer' }, // only present when trend is Up or Down (positions moved)
        },
      },
    },
  },
} as const;

const batter = {
  type: 'object',
  required: ['id', 'name', 'runs', 'balls', 'fours', 'sixes', 'strkrate', 'outdec', 'iscaptain', 'iskeeper'],
  properties: { id: INT, name: STR, runs: INT, balls: INT, fours: INT, sixes: INT, strkrate: STR, outdec: STR, iscaptain: BOOL, iskeeper: BOOL },
} as const;
const bowler = {
  type: 'object',
  required: ['id', 'name', 'overs', 'maidens', 'runs', 'wickets', 'economy'],
  properties: { id: INT, name: STR, overs: { type: 'string', pattern: '^[0-9]+(\\.[0-5])?$' }, maidens: INT, runs: INT, wickets: INT, economy: STR },
} as const;
const extras = {
  type: 'object',
  required: ['legbyes', 'byes', 'wides', 'noballs', 'penalty', 'total'],
  properties: { legbyes: INT, byes: INT, wides: INT, noballs: INT, penalty: INT, total: INT },
} as const;

export const scorecardSchema = {
  type: 'object',
  required: ['scorecard', 'ismatchcomplete', 'status'],
  properties: {
    ismatchcomplete: BOOL,
    status: STR,
    scorecard: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['inningsid', 'batsman', 'bowler', 'extras', 'score', 'wickets', 'overs', 'batteamname', 'fow', 'partnership'],
        properties: {
          inningsid: INT, batteamname: STR, batteamsname: STR, score: INT, wickets: INT, overs: NUM,
          batsman: { type: 'array', items: batter }, bowler: { type: 'array', items: bowler }, extras,
          fow: { type: 'object', required: ['fow'], properties: { fow: { type: 'array', items: { type: 'object', required: ['batsmanid', 'runs', 'overnbr'], properties: { batsmanid: INT, batsmanname: STR, overnbr: NUM, runs: INT } } } } },
          partnership: { type: 'object', required: ['partnership'], properties: { partnership: { type: 'array', items: { type: 'object', required: ['bat1id', 'bat1runs', 'bat2id', 'bat2runs', 'totalruns'], properties: { bat1id: INT, bat1runs: INT, bat2id: INT, bat2runs: INT, totalruns: INT } } } } },
        },
      },
    },
  },
} as const;

const infoTeam = { type: 'object', required: ['teamid', 'teamname', 'teamsname'], properties: { teamid: INT, teamname: STR, teamsname: STR } } as const;
const matchOfficial = { type: 'object', required: ['id', 'name', 'country'], properties: { id: INT, name: STR, country: STR } } as const;
const matchVenue = { type: 'object', required: ['ground', 'city', 'country', 'timezone'], properties: { ground: STR, city: STR, country: STR, timezone: STR } } as const;
export const matchInfoSchema = {
  type: 'object',
  required: ['matchid', 'matchdesc', 'matchformat', 'matchtype', 'seriesname', 'state', 'seriesstartdt', 'startdate', 'enddate', 'seriesenddt', 'status', 'shortstatus', 'tossstatus', 'team1', 'team2', 'umpire1', 'umpire2', 'umpire3', 'referee', 'venueinfo', 'appindex'],
  properties: {
    matchid: INT, matchdesc: STR, matchformat: STR, matchtype: STR, seriesname: STR, state: STR,
    seriesstartdt: { type: 'integer' }, startdate: { type: 'integer' }, enddate: { type: 'integer' }, seriesenddt: { type: 'integer' },
    status: STR, shortstatus: STR, tossstatus: STR, team1: infoTeam, team2: infoTeam,
    umpire1: matchOfficial, umpire2: matchOfficial, umpire3: matchOfficial, referee: matchOfficial,
    venueinfo: matchVenue,
    appindex: { type: 'object', required: ['weburl', 'seotitle'], properties: { weburl: STR, seotitle: STR } },
  },
} as const;

const listTeam = { type: 'object', required: ['teamId', 'teamName', 'teamSName'], properties: { teamId: INT, teamName: STR, teamSName: STR } } as const;
const listInnings = {
  type: 'object',
  required: ['runs', 'overs', 'wickets'],
  properties: { runs: INT, overs: NUM, wickets: INT, inningsId: INT, isDeclared: BOOL },
} as const;
const listTeamScore = {
  type: 'object',
  properties: { inngs1: listInnings, inngs2: listInnings },
} as const;
export const matchListSchema = {
  type: 'object',
  required: ['filters', 'typeMatches'],
  properties: {
    filters: { type: 'object', required: ['matchType'], properties: { matchType: { type: 'array', items: STR } } },
    typeMatches: {
      type: 'array',
      items: {
        type: 'object',
        required: ['matchType', 'seriesMatches'],
        properties: {
          matchType: STR,
          seriesMatches: {
            type: 'array',
            items: {
              type: 'object',
              oneOf: [{ required: ['seriesAdWrapper'] }, { required: ['ad'] }],
              properties: {
                seriesAdWrapper: {
                  type: 'object',
                  required: ['seriesId', 'seriesName', 'matches'],
                  properties: {
                    seriesId: INT, seriesName: STR,
                    matches: {
                      type: 'array',
                      items: {
                        type: 'object',
                        required: ['matchInfo'],
                        properties: {
                          matchInfo: {
                            type: 'object',
                            required: ['matchId', 'seriesId', 'matchDesc', 'matchFormat', 'state', 'status', 'startDate', 'endDate', 'team1', 'team2'],
                            properties: {
                              matchId: INT, seriesId: INT, matchDesc: STR,
                              matchFormat: STR,
                              state: STR, status: STR, startDate: NUMSTR, endDate: NUMSTR,
                              team1: listTeam, team2: listTeam,
                            },
                          },
                          matchScore: {
                            type: 'object',
                            properties: { team1Score: listTeamScore, team2Score: listTeamScore },
                          },
                        },
                      },
                    },
                  },
                },
                ad: { type: 'object' },
              },
            },
          },
        },
      },
    },
  },
} as const;

const listMatch = {
  type: 'object',
  required: ['matchInfo'],
  properties: {
    matchInfo: {
      type: 'object',
      required: ['matchId', 'matchDesc', 'matchFormat', 'startDate', 'state', 'status', 'team1', 'team2'],
      properties: { matchId: INT, seriesName: STR, matchDesc: STR, matchFormat: STR, startDate: NUMSTR, state: STR, status: STR, team1: listTeam, team2: listTeam },
    },
  },
} as const;

export const teamResultsSchema = {
  type: 'object',
  required: ['teamMatchesData'],
  properties: {
    teamMatchesData: {
      type: 'array',
      items: {
        type: 'object',
        oneOf: [{ required: ['matchDetailsMap'] }, { required: ['adDetail'] }],
        properties: {
          matchDetailsMap: { type: 'object', required: ['key', 'match'], properties: { key: STR, seriesId: INT, match: { type: 'array', items: listMatch } } },
          adDetail: { type: 'object' },
        },
      },
    },
  },
} as const;

export const playerSearchSchema = {
  type: 'object',
  required: ['player', 'category'],
  properties: {
    category: STR,
    player: { type: 'array', items: { type: 'object', required: ['id', 'name', 'teamName'], properties: { id: NUMSTR, name: STR, teamName: STR, faceImageId: INT, dob: STR } } },
  },
} as const;

export const gatewayMessageSchema = {
  type: 'object', required: ['message'], additionalProperties: false, properties: { message: STR },
} as const;
