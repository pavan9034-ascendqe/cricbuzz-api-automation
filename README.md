# Cricbuzz API Automation Framework

API test automation for the **Cricbuzz Cricket API on RapidAPI** (`https://cricbuzz-cricket.p.rapidapi.com`), built with **Playwright Test + TypeScript**: the same framework design as the ServeRest project.

| | |
|---|---|
| Application under test | Cricbuzz Cricket API (RapidAPI provider `cricketapilive`), read-only GET endpoints |
| Automated test cases | CB-API-001 … CB-API-005 (38 steps) |
| Automatable test cases (for agents) | CB-API-006 … CB-API-010 (31 steps, in the workbook only) |
| Data | Always live: no saved responses, no hard-coded match. The match under test is picked at run time |
| Requests per full run | about 12 (RapidAPI plan: 100 a day) |
| Reports | HTML, JUnit XML, JSON; API log attached to every test |

## 1. Setup

```bash
npm install
cp .env.example .env        # then put your RapidAPI key in CRICBUZZ_API_KEY
npx playwright test         # live run against RapidAPI
npm run report              # HTML report
```

Run one test case: `npx playwright test -g "CB-API-001"`

Debug against one specific completed match: `MATCH_ID=161282 npx playwright test` (normally leave `MATCH_ID` empty).

## 2. Folder structure

```
cricbuzz-api-automation/
├── .github/workflows/api-tests.yml  CI: type check on push/PR; live tests daily and on demand (key from repository secret)
├── config/environments.ts           Base URL, key, host, test data (TEAM_*, optional MATCH_ID), SLA, quota guard
├── src/
│   ├── core/BaseApiClient.ts        Only place HTTP happens: RapidAPI headers, timing, logging, JSON or text,
│   │                                429 retry, per-run cache, quota guard
│   ├── core/ApiLogger.ts, ApiResponse.ts
│   ├── api/clients.ts               StatsApi (rankings), MatchesApi (info, scorecard, lists), PlayersApi (search),
│   │                                TeamsApi (results), RawApi (any path, negative tests only)
│   ├── api/models.ts                Response types (note: string ids in rankings, number ids in scorecards)
│   ├── services/RankingService.ts   Fetch + validate rankings, filter a country, top N, common players
│   ├── services/MatchService.ts     Picks the match under test, scorecard arithmetic, format limits, result from scores
│   ├── utils/cricket.ts             Overs <-> balls, dismissed / run-out, strike rate, surname
│   ├── assertions/                  verify(res).hasStatus().matchesSchema().respondsWithinSla() (shared with ServeRest)
│   ├── schemas/index.ts             JSON-schema contracts from the verified API spec
│   ├── constants/                   Endpoints, exact messages, HTTP codes, tags
│   ├── fixtures/index.ts            Playwright fixtures: api, rankings, matches, logger
│   └── fixtures/steps.ts            Shared first step of match-based tests: pick the match
└── tests/
    ├── rankings/CB-API-001.top-players-common-formats.spec.ts
    ├── scorecard/CB-API-002.scorecard-integrity.spec.ts
    ├── matches/CB-API-003.match-result-reconciliation.spec.ts
    ├── players/CB-API-004.player-identity-across-endpoints.spec.ts
    └── errors/CB-API-005.gateway-errors.spec.ts
```

## 3. Test cases

| ID | Scenario | Calls |
|---|---|---|
| CB-API-001 | From the ODI, Test and T20 batting rankings, India's top 5 per format and the players common to all three | 3 |
| CB-API-002 | Every number in the scorecard of the picked match adds up (runs, extras, wickets, bowling, overs, strike rates) | 3 |
| CB-API-003 | Winner, margin and toss of the picked match agree across match info and scorecard; recent-matches list is usable | 4 |
| CB-API-004 | India's ranked batsmen (rankings of the match's format) who played the picked match have the same id, name and picture in rankings, scorecard and search | 4 |
| CB-API-005 | No key → 401 with the exact gateway message; unknown ranking category → empty 204; unknown route → 404 JSON | 7 |

Shared responses are fetched once per run, so a full run makes about 12 requests, not 21.

**CB-API-006 … CB-API-010** (partnerships rebuild the innings, rankings data quality and cross-format identity, player search, match info details, recent-matches data quality) are **automatable test cases with no script in this repository, on purpose**: they are for SDET agents to automate with this framework. They use only the endpoints above.

## 4. Live data: what the tests do and do not assume

- **Rankings change weekly.** CB-API-001 never hard-codes names: it checks the filtering and comparison logic and **reports** the result (see the test's annotations in the HTML report). On 2 Dec 2026 India had 4 (ODI), 3 (Test) and 4 (T20) ranked batsmen and **no player common to all three**; Shubman Gill was in ODI and Test.
- **The match is never hard-coded.** Each run picks it from `GET /teams/v1/{TEAM_ID}/results`: the team's newest match (by `startDate`; the list is grouped by series, not sorted) that is `Complete`, `matchFormat` ODI or T20, `matchDesc` containing `ODI` or `T20I` (this leaves out Hong Kong Sixes, which are marked T20), and `status` exactly `<team> won by <n> runs|wkts` (no draw, tie, no result, abandoned or DLS). On 2 Dec 2026 that was 161282 (India vs New Zealand, 5th ODI, India won by 22 runs). If none qualifies, the match-based tests are **skipped** with the reason in the report. The picked match is shown as the "Match under test" annotation.
- **Recent matches change daily.** CB-API-003 only checks the list's structure and skips advert entries.

## 5. API quirks the framework handles (all verified with real responses)

- Rankings return 14–15 entries, ranks can have gaps and ties (Test on 2 Dec 2026: 3, 3, 5 … 12, 12, 14), and every value is a string except `difference` (a number, present only when `trend` is Up or Down).
- Overs are cricket notation: `41.4` = 41 overs 4 balls. Use `oversToBalls()`.
- A bowler's `balls` and an innings' `ballnbr` are **overs × 10**, not real balls: never use them.
- `outdec` `""` = did not bat; `"not out"` = batted, not dismissed.
- Match info `status` holds the **toss** text for some completed matches and the result for others; use `shortstatus` for the result.
- Match info uses lowercase keys (`teamid`), match lists use camelCase (`teamId`).
- No key → **401** `{"message":"Invalid API key. Go to https://docs.rapidapi.com/docs/keys-and-key-rotation for more info."}`
- Unknown ranking category → **204** with an empty body (until about 2 Dec 2026 it was a plain-text 404).
- Unknown route → **404** JSON `{"message":"Endpoint '/stats/v1/rankingsx/batsmen' does not exist"}`.
- Two keyless requests in a row can get a **429**; the client waits for `Retry-After` and retries.

## 6. Conventions

- File = `<TestCaseID>.<short-name>.spec.ts`; title starts with the ID; each `test.step` = one workbook step.
- Never call `request.*` in a test: use `api.*` or a service. Never hard-code live values.
- The key lives only in `.env` (git-ignored) or the CI secret `CRICBUZZ_API_KEY`.
