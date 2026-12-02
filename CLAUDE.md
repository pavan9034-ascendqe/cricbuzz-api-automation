# Cricbuzz API Automation – project context for Claude

## Who and why
- Owner: Pavan (QA/SDET, AscendQE). Keep answers short and direct. For agent doubts, say which option to choose first.
- This project is used to **benchmark in-house AI SDET agents**: mySDET (orchestrator), myGenie (code generation), myVega (test runner), myAstra (failure reports), myNova, myHelm.
  The agents read test cases (xlsx, MyDiya template) and the API spec (uploaded to RAG & KBs → API Docs), generate Playwright scripts, run them, and raise "Your decision is needed" doubts.
  The agents **cannot call the API directly**, so the spec must be 100% accurate to the real responses.

## Rules (do not break)
- Never put the RapidAPI key in code, test cases, spec, zip or the agent platform. It lives only in `.env` (git-ignored) or the CI secret `CRICBUZZ_API_KEY`.
- The env var is `CRICBUZZ_API_KEY` (with underscores). The agent brief once had the wrong name `CRICBUZZAPIKEY`.
- The spec JSON and the test-case xlsx are delivered separately and are never inside the project zip.
- No parallel bursts or security probing against the shared public API (free RapidAPI quota).

## API
- RapidAPI Cricbuzz: base `https://cricbuzz-cricket.p.rapidapi.com`, headers `X-RapidAPI-Key`, `X-RapidAPI-Host: cricbuzz-cricket.p.rapidapi.com`.
- No key → 401 `{"message":"Invalid API key. Go to https://docs.rapidapi.com/docs/keys-and-key-rotation for more info."}`.
- Unknown value in a valid route (e.g. rankings category `players`) → **204, empty body** (changed 2 Dec 2026; was plain-text 404). Unknown route (e.g. `/stats/v1/rankingsx/batsmen`) → 404 JSON `{"message":"Endpoint '/stats/v1/rankingsx/batsmen' does not exist"}`.
- Quota: **100 requests per plan period** (`x-ratelimit-requests-limit/-remaining/-reset`); 429 with Retry-After. Two keyless calls in a row get a 429 (retry handles it). A full run ≈ 12 requests.
- **No hard-coded match.** `MatchService.pickMatch()` uses `GET /teams/v1/{TEAM_ID}/results`: newest by `startDate` (list is grouped by series, not sorted), `Complete`, ODI/T20, `matchDesc` has `ODI`/`T20I` (drops Hong Kong Sixes, marked T20), status `^.+ won by \d+ (runs?|wkts?)$` (drops draw/abandoned/DLS). None → match tests skip. `MATCH_ID` = optional debug override only. India teamId = 2. On 2 Dec 2026 the pick was 161282 (IND vs NZ 5th ODI).

## Framework (same style as the ServeRest project)
- Playwright Test (API only, no browser – `npx playwright install` is not needed), TypeScript, ESM, AJV + ajv-formats, dotenv.
- Layers: `src/core/BaseApiClient.ts` → `src/api/clients.ts` (StatsApi, MatchesApi, PlayersApi, CricbuzzApi facade) → `src/services/` (RankingService, MatchService) → `src/fixtures/index.ts` (DI) → `tests/`.
- Fluent assertions: `verify(res).hasStatus().hasMessage().matchesSchema().respondsWithinSla().hasHeader()`. SLA (8 s) is a warning annotation unless `STRICT_SLA=true`.
- **Live only** (owner's decision 2 Dec 2026): no replay/record modes, no saved responses. Per-run cache shares identical GETs. Quota guard stops at `MIN_QUOTA_REMAINING=20`.
- Match-based tests start with the shared step `pickMatchStep()` (`src/fixtures/steps.ts`); `api.raw.fetch(path)` exists for negative tests only.
- CI: push/PR = type check only; live tests run daily (03:30 UTC) and on manual dispatch.

## Test cases (10)
- CB-API-001..005 = **automated** (code in `tests/`): 001 rankings top-5 India + common player across ODI/Test/T20; 002 scorecard integrity; 003 match result reconciliation; 004 player identity across rankings (of the match's format)/scorecard/search; 005 gateway errors (401 no key, 204 unknown category, 404 unknown route, 200 controls).
- CB-API-006..010 = **automatable, no code shipped** – these are for the agents to generate and execute (real code-generation test).
- Step texts of 001–005 in the xlsx match the code's `test.step` titles exactly (verified 2 Dec 2026, 38 steps). Keep them identical when changing either. Step 1 of 002–006 and 009 = "Pick the match: …". CB-API-008 searches the surname of the No. 1 ODI batsman (not a fixed "Gill").

## Verified data quirks
- Rankings: all values are strings except optional `difference` (integer, only when `trend` is Up/Down; positive = Up, negative = Down). `trend` ∈ Up/Down/Flat. 14–15 entries only. **Ranks can have gaps and ties** (Test 2 Dec 2026: 1,2,3,3,5…12,12,14,15). Rule: in API order ranks never decrease; ids unique; one lastUpdatedOn.
- "Top 5 of India" means up to 5 (lists are short). On 2 Dec 2026 no Indian is in all three formats; Gill is in ODI + Test. CB-API-001 checks the logic and reports names as annotations.
- Overs use cricket notation (41.4 = 250 balls). Bowler `balls` and innings `ballnbr` are overs × 10. `outdec` "" = did not bat, "not out" = batted, not dismissed.
- Match info (`/mcenter/v1/{id}`): flat object, lowercase keys; `status` holds toss text for some matches and the result for others, so use `shortstatus` ("IND won"). team1/team2 order can differ from lists; timezone can be empty; series dates can equal match dates.
- Recent matches: camelCase, contain `{"ad":…}` entries to skip, overs can end in .6.
- Player search: partial, case-insensitive; `faceImageId` is a number there but a string in rankings.
- Partnership ball counts don't always add up; runs do.

## Change history worth knowing
- 2 Dec 2026: tie rule changed from strictly increasing to non-decreasing (owner's decision on an agent doubt); `difference` added to schema and spec; `RankingService.fetch` no longer sorts (the order check was meaningless before); rankings fixtures replaced with live data of 2 Dec 2026.
- 2 Dec 2026 (later): went live-only and dynamic (see above). Spec 1.1.0 built from `cricbuzz-api-specification (1).json` (the richer copy) + `difference`, tie rule, TeamResults schema, 204/404 behaviour.
- Last mySDET run of CB-API-001 (live) passed in 2.3 s. Observed agent issues: endpoint picker failed and passed all 12 endpoints; myVega installs chromium unnecessarily; ~500K tokens for a case that needed no code.

## Commands
```bash
npm ci
cp .env.example .env            # add CRICBUZZ_API_KEY
npx playwright test             # live (≈12 requests)
npx playwright test tests/rankings/CB-API-001.top-players-common-formats.spec.ts
```

## Next steps
1. Upload the updated spec JSON (1.1.0) and the updated xlsx to the agent platform (replace the old ones).
2. Run the agents on CB-API-006..010 and review what they generate.
3. Fix the brief's env var name to `CRICBUZZ_API_KEY`.
