import { expect } from '@playwright/test';
import type { CricbuzzApi } from '../api/clients';
import type { FormatType, RankingCategory, RankingEntry } from '../api/models';
import { verify } from '../assertions/ApiAssert';
import { HTTP } from '../constants/messages';
import { rankingsSchema } from '../schemas';

export const FORMATS: FormatType[] = ['odi', 'test', 't20'];

export interface CountryTop {
  format: FormatType;
  players: RankingEntry[];
}

/** Business logic for ICC rankings: fetch, validate, filter by country, compare formats. */
export class RankingService {
  constructor(private readonly api: CricbuzzApi) {}

  /** Fetches a ranking list, checks status + contract, returns it in the order the API sent it. */
  async fetch(category: RankingCategory, format: FormatType): Promise<RankingEntry[]> {
    const res = await this.api.stats.rankings(category, format);
    verify(res).hasStatus(HTTP.OK).matchesSchema(rankingsSchema).respondsWithinSla();
    return res.body.rank; // keep API order: expectWellFormed checks that the API itself orders by rank
  }

  /** In API order, ranks are positive integers that never decrease (ties and gaps allowed), ids unique, one update date. */
  expectWellFormed(list: RankingEntry[], format: FormatType): void {
    expect(list.length, `${format}: ranking list should not be empty`).toBeGreaterThan(0);
    const ranks = list.map((p) => Number(p.rank));
    ranks.forEach((r) => expect(Number.isInteger(r) && r > 0, `${format}: rank "${r}"`).toBe(true));
    for (let i = 1; i < ranks.length; i++) expect(ranks[i], `${format}: ranks must not decrease (ties allowed)`).toBeGreaterThanOrEqual(ranks[i - 1]);
    expect(new Set(list.map((p) => p.id)).size, `${format}: duplicate player ids`).toBe(list.length);
    expect(new Set(list.map((p) => p.lastUpdatedOn)).size, `${format}: one lastUpdatedOn date`).toBe(1);
  }

  /** country and countryId must agree for every entry (India <-> "2"). */
  expectCountryIdsConsistent(list: RankingEntry[], countryName: string, countryId: string): void {
    for (const p of list) {
      expect(p.country === countryName, `${p.name}: country "${p.country}" vs countryId "${p.countryId}"`).toBe(p.countryId === countryId);
    }
  }

  /** Up to N players of one country, best rank first. */
  topOfCountry(list: RankingEntry[], countryName: string, n: number): RankingEntry[] {
    return list.filter((p) => p.country === countryName).sort((a, b) => Number(a.rank) - Number(b.rank)).slice(0, n);
  }

  /** Players present in every list (by id). */
  commonToAll(tops: CountryTop[]): RankingEntry[] {
    const [first, ...rest] = tops;
    return first.players.filter((p) => rest.every((t) => t.players.some((q) => q.id === p.id)));
  }

  /** id -> formats in which the player appears. */
  formatsByPlayer(tops: CountryTop[]): Map<string, { name: string; formats: FormatType[] }> {
    const map = new Map<string, { name: string; formats: FormatType[] }>();
    for (const t of tops) for (const p of t.players) {
      const e = map.get(p.id) ?? { name: p.name, formats: [] };
      e.formats.push(t.format);
      map.set(p.id, e);
    }
    return map;
  }
}
