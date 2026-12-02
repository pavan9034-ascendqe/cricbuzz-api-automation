# Cricbuzz API Automation Framework

API test automation for the **Cricbuzz Cricket API on RapidAPI** (`https://cricbuzz-cricket.p.rapidapi.com`), built with **Playwright Test + TypeScript**: the same framework design as the ServeRest project.

| | |
|---|---|
| Application under test | Cricbuzz Cricket API (RapidAPI provider `cricketapilive`), read-only GET endpoints |
| Automated test cases | CB-API-001 … CB-API-005 (33 steps) |
| Automatable test cases (for agents) | CB-API-006 … CB-API-010 (29 steps, in the workbook only) |
| Modes | `live` (real API), `replay` (saved real responses, no network, no quota), `record` (live + save) |
| Requests per full live run | 10 |
| Reports | HTML, JUnit XML, JSON; API log attached to every test |

## 1. Setup

```bash
npm install
cp .env.example .env        # then put your RapidAPI key in CRICBUZZ_API_KEY
npx playwright test         # live run against RapidAPI
npm run report              # HTML report
```

Run one test case: `npx playwright test -g "CB-API-001"`

Run without network or quota (saved responses from 2 Dec 2026):
```bash
MODE=replay npx playwright test               # Linux / Mac
$env:MODE="replay"; npx playwright test       # Windows PowerShell
```

Refresh the saved responses from the live API: `MODE=record npx playwright test`

## 2. Folder structure

```
cricbuzz-api-automation/
├── .github/workflows/api-tests.yml  CI: replay on push/PR, live on demand (key from repository secret)
├── config/environments.ts           Mode, base URL, key, host, test data (MATCH_ID, TEAM_*), SLA, quota guard
├── fixtures/responses/              9 real responses captured on 2 Dec 2026 (used by MODE=replay)
├── src/
│   ├── core/BaseApiClient.ts        Only place HTTP happens: RapidAPI headers, timing, logging, JSON or text,
│   │                                429 retry, live/replay/record, per-run cache, quota guard
│   ├── core/ApiLogger.ts, ApiResponse.ts
│   ├── api/clients.ts               StatsApi (rankings), MatchesApi (info, scorecard, lists), PlayersApi (search)
│   ├── api/models.ts                Response types (note: string ids in rankings, number ids in scorecards)
│   ├── services/RankingService.ts   Fetch + validate rankings, filter a country, top N, common players
│   ├── services/MatchService.ts     Scorecard arithmetic, format limits, result from scores, list parsing
│   ├── utils/cricket.ts             Overs <-> balls, dismissed / run-out, strike rate, surname
│   ├── assertions/                  verify(res).hasStatus().matchesSchema().respondsWithinSla() (shared with ServeRest)
│   ├── schemas/index.ts             JSON-schema contracts from the verified API spec
│   ├── constants/                   Endpoints, exact messages, HTTP codes, tags
│   └── fixtures/index.ts            Playwright fixtures: api, rankings, matches, logger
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
| CB-API-002 | Every number in the scorecard of match 151532 adds up (runs, extras, wickets, bowling, overs, strike rates) | 2 |
| CB-API-003 | Winner, margin and toss of match 151532 agree across match info and scorecard; recent-matches list is usable | 3 |
| CB-API-004 | India's ranked ODI batsmen who played match 151532 have the same id, name and picture in rankings, scorecard and search | 3 |
| CB-API-005 | No key → 401 with the exact gateway message; unknown ranking category → 204 with an empty body | 4 |

Shared responses are fetched once per run, so a full run makes 10 requests, not 15.

**CB-API-006 … CB-API-010** (partnerships rebuild the innings, rankings data quality and cross-format identity, player search, match info details, recent-matches data quality) are **automatable test cases with no script in this repository, on purpose**: they are for SDET agents to automate with this framework. They use only the endpoints above, so they also run offline with `MODE=replay` using the saved responses in `fixtures/responses`.

## 4. Live data: what the tests do and do not assume

- **Rankings change weekly.** CB-API-001 never hard-codes names: it checks the filtering and comparison logic and **reports** the result (see the test's annotations in the HTML report). On 2 Dec 2026 India had 4 (ODI), 3 (Test) and 4 (T20) ranked batsmen and **no player common to all three**; Shubman Gill was in ODI and Test.
- **MATCH_ID must be a completed match.** 151532 = India vs West Indies, 1st ODI, 2026 (India won by 8 wkts).
- **Recent matches change daily.** CB-API-003 only checks the list's structure and skips advert entries.

## 5. API quirks the framework handles (all verified with real responses)

- Rankings return 14–15 entries, ranks can have gaps (13 missing), and every value is a string.
- Overs are cricket notation: `41.4` = 41 overs 4 balls. Use `oversToBalls()`.
- A bowler's `balls` and an innings' `ballnbr` are **overs × 10**, not real balls: never use them.
- `outdec` `""` = did not bat; `"not out"` = batted, not dismissed.
- Match info `status` can hold the **toss** text for a completed match; the result is in `shortstatus`.
- Match info uses lowercase keys (`teamid`), match lists use camelCase (`teamId`).
- No key → **401** `{"message":"Invalid API key. Go to https://docs.rapidapi.com/docs/keys-and-key-rotation for more info."}`
- Unknown ranking category → **204** with an empty body (until 2 Dec 2026 it was a plain-text **404** `404 page not found`).
- Tied ratings share a rank (e.g. two players at 3, next is 5), and entries whose `trend` is Up/Down carry an integer `difference`.

## 6. Conventions

- File = `<TestCaseID>.<short-name>.spec.ts`; title starts with the ID; each `test.step` = one workbook step.
- Never call `request.*` in a test: use `api.*` or a service. Never hard-code live values.
- The key lives only in `.env` (git-ignored) or the CI secret `CRICBUZZ_API_KEY`.
