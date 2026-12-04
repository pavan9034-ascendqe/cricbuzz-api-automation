import { test, expect } from '../../src/fixtures';
import type { PlayerSearch, RankingEntry } from '../../src/api/models';
import { verify } from '../../src/assertions/ApiAssert';
import { HTTP, TAG } from '../../src/constants/messages';
import { playerSearchSchema } from '../../src/schemas';
import { FORMATS } from '../../src/services/RankingService';
import { surname } from '../../src/utils/cricket';

/**
 * CB-API-008 - Search by the No. 1 ODI batsman's surname and reconcile every matching
 * ranked batsman across ODI, Test, and T20 against the player-search result.
 * Requirement: CB-REQ-PLR-02
 */
test.describe('CB-API-008 Player search by surname across rankings', () => {
  test(`CB-API-008 surname search returns valid players and every matching ranked batsman ${TAG.REGRESSION}`, async ({ api, rankings }) => {
    let searchText: string;
    let searchPlayers: PlayerSearch['player'];
    const rankedByFormat = {} as Record<(typeof FORMATS)[number], RankingEntry[]>;

    await test.step('Fetch ODI batsmen rankings and search by the No. 1 batsman surname', async () => {
      rankedByFormat.odi = await rankings.fetch('batsmen', 'odi');
      const numberOne = rankedByFormat.odi.find((player) => player.rank === '1');
      expect(numberOne, 'ODI rankings include the No. 1 batsman').toBeDefined();
      searchText = surname(numberOne!.name);
      expect(searchText.length, 'No. 1 ODI batsman has a surname').toBeGreaterThan(0);

      const response = await api.players.search(searchText);
      verify(response).hasStatus(HTTP.OK).matchesSchema(playerSearchSchema).respondsWithinSla();
      expect(response.body.category).toBe(searchText);
      expect(response.body.player.length, `Search for ${searchText} returns at least one player`).toBeGreaterThan(0);
      searchPlayers = response.body.player;

      test.info().annotations.push({ type: 'Runtime surname search', description: `${searchText} (${searchPlayers.length} results)` });
    });

    await test.step('Every search result contains the surname and has a unique id', async () => {
      const normalizedSearch = searchText.toLowerCase();
      for (const player of searchPlayers) {
        expect(player.name.toLowerCase(), `Search result ${player.name} contains ${searchText}`).toContain(normalizedSearch);
      }
      expect(new Set(searchPlayers.map((player) => player.id)).size, 'Search result ids are unique').toBe(searchPlayers.length);
    });

    await test.step('Every date of birth is N/A or a valid, non-future calendar date', async () => {
      const today = new Date();
      const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
      for (const player of searchPlayers) {
        if (player.dob === 'N/A') continue;

        expect(player.dob, `${player.name} DOB format`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const [year, month, day] = player.dob.split('-').map(Number);
        const parsed = new Date(Date.UTC(year, month - 1, day));
        expect(
          [parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, parsed.getUTCDate()],
          `${player.name} DOB is a real calendar date`,
        ).toEqual([year, month, day]);
        expect(parsed.getTime(), `${player.name} DOB is not in the future`).toBeLessThanOrEqual(todayUtc);
      }
    });

    await test.step('Collect every surname-matching batsman from ODI, Test, and T20 rankings', async () => {
      for (const format of FORMATS) {
        if (!rankedByFormat[format]) rankedByFormat[format] = await rankings.fetch('batsmen', format);
      }

      const matchingRankedPlayers = FORMATS.flatMap((format) =>
        rankedByFormat[format].filter((player) => player.name.toLowerCase().includes(searchText.toLowerCase())),
      );
      expect(matchingRankedPlayers.length, `At least one ranked batsman contains ${searchText}`).toBeGreaterThan(0);

      const odiNumberOne = rankedByFormat.odi.find((player) => player.rank === '1');
      expect(odiNumberOne, 'ODI rankings include the No. 1 batsman').toBeDefined();
      expect(odiNumberOne!.name.toLowerCase()).toContain(searchText.toLowerCase());

      test.info().annotations.push({
        type: 'Ranked surname matches',
        description: matchingRankedPlayers.map((player) => `${player.name} (${player.id})`).join(', '),
      });
    });

    await test.step('Every matching ranked batsman is found in search with the same id, name, country, and picture', async () => {
      for (const format of FORMATS) {
        const matchingRankedPlayers = rankedByFormat[format].filter((player) =>
          player.name.toLowerCase().includes(searchText.toLowerCase()),
        );
        for (const rankedPlayer of matchingRankedPlayers) {
          const searchPlayer = searchPlayers.find((player) => player.id === rankedPlayer.id);
          expect(searchPlayer, `${rankedPlayer.name} (${rankedPlayer.id}) from ${format.toUpperCase()} rankings is in search results`).toBeDefined();
          expect(searchPlayer!.name).toBe(rankedPlayer.name);
          expect(searchPlayer!.teamName).toBe(rankedPlayer.country);
          expect(String(searchPlayer!.faceImageId)).toBe(rankedPlayer.faceImageId);
        }
      }
    });
  });
});
