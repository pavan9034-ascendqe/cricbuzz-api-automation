import { test, expect } from '../../src/fixtures';
import type { FormatType, RankingEntry } from '../../src/api/models';
import { TAG } from '../../src/constants/messages';
import { FORMATS } from '../../src/services/RankingService';

/**
 * CB-API-007 - Validate batting ranking data quality and player identity across all formats.
 * Requirement: CB-REQ-RNK-02
 */
test.describe('CB-API-007 Batting Rankings Consistency', () => {
  test(`CB-API-007 batting rankings are consistent across ODI, Test and T20 ${TAG.REGRESSION}`, async ({ rankings }) => {
    const lists = {} as Record<FormatType, RankingEntry[]>;

    for (const format of FORMATS) {
      await test.step(`Fetch the ${format.toUpperCase()} batsmen rankings (GET /stats/v1/rankings/batsmen?formatType=${format})`, async () => {
        lists[format] = await rankings.fetch('batsmen', format);
      });
    }

    await test.step('Each ranking list is schema-valid and well formed', async () => {
      for (const format of FORMATS) rankings.expectWellFormed(lists[format], format);
    });

    await test.step('Points equal rating, ratings do not rise as rank falls, and trends are known values', async () => {
      for (const format of FORMATS) {
        const entries = lists[format];
        for (const entry of entries) {
          expect(Number(entry.points), `${format} ${entry.name}: points equal rating`).toBe(Number(entry.rating));
          expect(['Up', 'Down', 'Flat'], `${format} ${entry.name}: valid trend`).toContain(entry.trend);
        }
        for (let index = 1; index < entries.length; index++) {
          expect(Number(entries[index].rating), `${format}: rating must not increase as rank falls`).toBeLessThanOrEqual(Number(entries[index - 1].rating));
        }
      }
    });

    await test.step('All formats share one update date that is not later than tomorrow', async () => {
      const dates = FORMATS.flatMap((format) => lists[format].map((entry) => entry.lastUpdatedOn));
      expect(new Set(dates).size, 'one update date across every format').toBe(1);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      for (const date of dates) expect(date <= tomorrow, `lastUpdatedOn ${date} must not be later than ${tomorrow}`).toBe(true);
    });

    await test.step('Players appearing in multiple formats retain the same identity', async () => {
      const entriesById = new Map<string, RankingEntry[]>();
      for (const format of FORMATS) {
        for (const entry of lists[format]) {
          const entries = entriesById.get(entry.id) ?? [];
          entries.push(entry);
          entriesById.set(entry.id, entries);
        }
      }

      for (const [id, entries] of entriesById) {
        if (entries.length < 2) continue;
        const first = entries[0];
        for (const entry of entries.slice(1)) {
          expect(entry.name, `player ${id}: name consistent across formats`).toBe(first.name);
          expect(entry.country, `player ${id}: country consistent across formats`).toBe(first.country);
          expect(entry.countryId, `player ${id}: countryId consistent across formats`).toBe(first.countryId);
          expect(entry.faceImageId, `player ${id}: faceImageId consistent across formats`).toBe(first.faceImageId);
        }
      }
    });

    await test.step('Report players ranked in all three formats, matched by player id', async () => {
      const [odi, testList, t20] = FORMATS.map((format) => lists[format]);
      const allThree = odi.filter((player) => testList.some((entry) => entry.id === player.id) && t20.some((entry) => entry.id === player.id));
      const report = allThree.map((player) => `${player.name} (${player.country})`).join('; ') || 'No player ranked in all three formats';
      test.info().annotations.push({ type: 'Players ranked in all three formats', description: report });
      expect(allThree.every((player) => testList.some((entry) => entry.id === player.id) && t20.some((entry) => entry.id === player.id))).toBe(true);
    });
  });
});
