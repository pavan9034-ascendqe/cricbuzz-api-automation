import { test, expect } from '../../src/fixtures';
import type { MatchInfo } from '../../src/api/models';
import { TAG } from '../../src/constants/messages';

const INDIA_TEAM_ID = 2;
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

/**
 * CB-API-009 - Match info of the latest completed match has consistent format, dates, officials, venue and links.
 * Requirement: CB-REQ-MAT-02
 */
test.describe('CB-API-009 Match info consistency', () => {
  test(`CB-API-009 Latest completed India ODI/T20I match details are consistent ${TAG.REGRESSION}`, async ({ matches }) => {
    let matchId: number;
    let info: MatchInfo;

    await test.step('Pick India’s latest completed ODI or T20I with a clear result from live team results', async () => {
      const results = await matches.getTeamResults(INDIA_TEAM_ID);
      const picked = matches.resultsIn(results).find((match) => matches.isUsableMatch(match, INDIA_TEAM_ID));
      test.skip(!picked, `No completed India ODI or T20I with a clear result in GET /teams/v1/${INDIA_TEAM_ID}/results`);
      matchId = picked!.matchInfo.matchId;
      const i = picked!.matchInfo;
      test.info().annotations.push({
        type: 'Match under test',
        description: `${matchId}: ${i.team1.teamName} vs ${i.team2.teamName}, ${i.matchDesc} (${i.status.trim()})`,
      });
      expect(i.state).toBe('Complete');
      expect(['ODI', 'T20']).toContain(i.matchFormat.toUpperCase());
      expect(/\b(ODI|T20I)\b/.test(i.matchDesc)).toBe(true);
      expect(/^.+ won by \d+ (?:runs?|wkts?)$/.test(i.status.trim())).toBe(true);
    });

    await test.step('Fetch match info and confirm its international format agrees with the match description', async () => {
      info = await matches.getInfo(matchId);
      expect(['ODI', 'T20']).toContain(info.matchformat);
      if (info.matchformat === 'ODI') expect(info.matchdesc).toContain('ODI');
      if (info.matchformat === 'T20') expect(info.matchdesc).toContain('T20I');
      expect(info.matchtype).toBe('International');
    });

    await test.step('Confirm the match dates lie within the series dates and duration is under 12 hours', async () => {
      expect(info.seriesstartdt).toBeLessThanOrEqual(info.startdate);
      expect(info.startdate).toBeLessThanOrEqual(info.enddate);
      expect(info.enddate).toBeLessThanOrEqual(info.seriesenddt);
      expect(info.enddate - info.startdate).toBeLessThan(TWELVE_HOURS_MS);
    });

    await test.step('Confirm all four named officials have distinct identities and valid country codes', async () => {
      const officials = [info.umpire1, info.umpire2, info.umpire3, info.referee];
      expect(new Set(officials.map((official) => official.id)).size).toBe(4);
      for (const official of officials) {
        expect(official.name.trim().length).toBeGreaterThan(0);
        expect(official.country).toMatch(/^[A-Z]{2,3}$/);
      }
    });

    await test.step('Confirm the venue is populated and matches the host country for a tour series', async () => {
      expect(info.venueinfo.ground.trim().length).toBeGreaterThan(0);
      expect(info.venueinfo.city.trim().length).toBeGreaterThan(0);
      const tour = /^.+ tour of (.+?)(?:,)?\s+\d{4}$/i.exec(info.seriesname ?? '');
      if (tour) expect(info.venueinfo.country).toBe(tour[1]);
    });

    await test.step('Confirm the web URL and SEO title identify this match', async () => {
      expect(info.appindex.weburl).toContain(`/${matchId}/`);
      expect(info.appindex.seotitle).toContain(`${info.team1.teamsname} vs ${info.team2.teamsname}`);
      expect(info.appindex.seotitle).toContain(info.matchdesc);
    });
  });
});
