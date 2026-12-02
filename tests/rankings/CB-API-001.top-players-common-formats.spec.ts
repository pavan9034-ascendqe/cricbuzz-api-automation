import { test, expect } from '../../src/fixtures';
import { env } from '../../config/environments';
import type { RankingEntry } from '../../src/api/models';
import { TAG } from '../../src/constants/messages';
import { FORMATS, type CountryTop } from '../../src/services/RankingService';

/**
 * CB-API-001 - From the ODI, Test and T20 batting rankings, find the team's (default India) top 5 batsmen per format
 * and the players common to all three formats.
 * Rankings change weekly, so the test checks the logic and REPORTS the names; it never hard-codes them.
 * Requirement: CB-REQ-RNK-01
 */
test.describe('CB-API-001 Rankings', () => {
  test(`CB-API-001 ${env.team.name}'s top ${env.topN} batsmen in ODI, Test and T20 and the players common to all three formats ${TAG.SMOKE} ${TAG.REGRESSION}`, async ({ rankings }) => {
    const lists = {} as Record<(typeof FORMATS)[number], RankingEntry[]>;
    const tops: CountryTop[] = [];
    const show = (ps: RankingEntry[]) => ps.map((p) => `${p.name} (${p.rank})`).join(', ') || 'none';

    for (const format of FORMATS) {
      await test.step(`Fetch the ${format.toUpperCase()} batsmen rankings (GET /stats/v1/rankings/batsmen?formatType=${format})`, async () => {
        lists[format] = await rankings.fetch('batsmen', format);
      });
    }

    await test.step('Each list is well formed: ranks never decrease (ties and gaps allowed), ids unique, one lastUpdatedOn date', async () => {
      for (const format of FORMATS) rankings.expectWellFormed(lists[format], format);
    });

    await test.step(`country and countryId agree for every entry (${env.team.name} = "${env.team.id}")`, async () => {
      for (const format of FORMATS) rankings.expectCountryIdsConsistent(lists[format], env.team.name, env.team.id);
    });

    await test.step(`Keep up to ${env.topN} ${env.team.name} players per format, best rank first`, async () => {
      for (const format of FORMATS) {
        const players = rankings.topOfCountry(lists[format], env.team.name, env.topN);
        expect(players.length, `${format}: at least one ${env.team.name} player`).toBeGreaterThan(0);
        expect(players.length).toBeLessThanOrEqual(env.topN);
        players.forEach((p) => expect(p.country).toBe(env.team.name));
        expect(players.map((p) => Number(p.rank))).toEqual([...players.map((p) => Number(p.rank))].sort((a, b) => a - b));
        // Nobody of the country is ranked better than the last one kept and left out
        const left = lists[format].filter((p) => p.country === env.team.name && !players.includes(p));
        left.forEach((p) => expect(Number(p.rank)).toBeGreaterThan(Number(players[players.length - 1].rank)));
        tops.push({ format, players });
        test.info().annotations.push({ type: `${env.team.name} top - ${format.toUpperCase()}`, description: show(players) });
      }
    });

    await test.step('Find the players common to all three formats (matched by player id)', async () => {
      const common = rankings.commonToAll(tops);
      // The same players must come out when matching by name: ids and names agree across formats
      const byName = tops[0].players.filter((p) => tops.slice(1).every((t) => t.players.some((q) => q.name === p.name)));
      expect(common.map((p) => p.name).sort()).toEqual(byName.map((p) => p.name).sort());
      for (const p of common) for (const t of tops) expect(t.players.find((q) => q.id === p.id)?.name).toBe(p.name);
      test.info().annotations.push({ type: 'Common to all 3 formats', description: common.length ? common.map((p) => p.name).join(', ') : 'No common player' });
    });

    await test.step('Report the players found in exactly two formats', async () => {
      const two = [...rankings.formatsByPlayer(tops).values()].filter((e) => e.formats.length === 2);
      two.forEach((e) => expect(new Set(e.formats).size).toBe(2));
      test.info().annotations.push({ type: 'In exactly 2 formats', description: two.map((e) => `${e.name} [${e.formats.join(', ')}]`).join('; ') || 'none' });
    });
  });
});
