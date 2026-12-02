import fs from 'node:fs';
import path from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { env } from '../../config/environments';
import type { ApiLogger } from './ApiLogger';
import type { ApiResponse } from './ApiResponse';

export interface RequestOptions {
  query?: Record<string, string | number>;
  /** Leave the X-RapidAPI-Key header out (negative tests). */
  withoutKey?: boolean;
}

interface SavedResponse {
  request: string;
  status: number;
  contentType: string;
  body: unknown;
  recordedAt: string;
}

const FIXTURES = path.resolve('fixtures/responses');

/**
 * One response per request URL per run. Tests that need the same data (e.g. the ODI rankings)
 * share it instead of spending quota again. Error requests (withoutKey) are never shared.
 */
const runCache = new Map<string, ApiResponse<unknown>>();

/** Lowest quota seen in this run (from RapidAPI's x-ratelimit-requests-remaining header). */
let quotaRemaining: number | undefined;

/**
 * The only place HTTP happens. Adds the RapidAPI headers, times and logs each call,
 * parses JSON or keeps plain text, retries on 429, and supports live / replay / record modes.
 */
export abstract class BaseApiClient {
  constructor(
    protected readonly request: APIRequestContext,
    protected readonly logger: ApiLogger,
  ) {}

  protected async get<T>(urlPath: string, opts: RequestOptions = {}): Promise<ApiResponse<T>> {
    const query = opts.query ? '?' + new URLSearchParams(Object.entries(opts.query).map(([k, v]) => [k, String(v)])).toString() : '';
    const key = `GET ${urlPath}${query}${opts.withoutKey ? ' #nokey' : ''}`;

    if (!opts.withoutKey && runCache.has(key)) return runCache.get(key) as ApiResponse<T>;

    const res = env.mode === 'replay' ? this.replay<T>(key) : await this.call<T>(urlPath, query, key, opts);
    if (env.mode === 'record') this.save(key, res);
    if (!opts.withoutKey && res.status === 200) runCache.set(key, res);
    return res;
  }

  private async call<T>(urlPath: string, query: string, key: string, opts: RequestOptions): Promise<ApiResponse<T>> {
    if (!env.apiKey && !opts.withoutKey) {
      throw new Error('CRICBUZZ_API_KEY is not set. Copy .env.example to .env and add your RapidAPI key, or run with MODE=replay.');
    }
    if (quotaRemaining !== undefined && quotaRemaining < env.minQuotaRemaining) {
      throw new Error(`Stopped to protect the monthly quota: only ${quotaRemaining} requests left (MIN_QUOTA_REMAINING=${env.minQuotaRemaining}).`);
    }
    const headers: Record<string, string> = { 'X-RapidAPI-Host': env.host, Accept: 'application/json' };
    if (!opts.withoutKey) headers['X-RapidAPI-Key'] = env.apiKey;

    let attempt = 0;
    let started = Date.now();
    let res = await this.request.get(urlPath + query, { headers, timeout: env.requestTimeoutMs });
    while (res.status() === 429 && attempt < env.maxRateLimitRetries) {
      attempt++;
      const waitSec = Math.min(Number(res.headers()['retry-after']) || 5, 60);
      console.warn(`[api] 429 on ${key}: retry ${attempt}/${env.maxRateLimitRetries} in ${waitSec}s`);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      started = Date.now();
      res = await this.request.get(urlPath + query, { headers, timeout: env.requestTimeoutMs });
    }
    const durationMs = Date.now() - started;

    const remaining = Number(res.headers()['x-ratelimit-requests-remaining']);
    if (Number.isFinite(remaining)) quotaRemaining = Math.min(quotaRemaining ?? remaining, remaining);

    const text = await res.text();
    const contentType = res.headers()['content-type'] ?? '';
    const body = parseBody(text, contentType);
    this.logger.add({ timestamp: new Date(started).toISOString(), method: 'GET', url: res.url(), status: res.status(), durationMs, responseBody: body });
    return { status: res.status(), body: body as T, headers: { ...res.headers(), 'content-type': contentType }, durationMs, url: res.url(), method: 'GET' };
  }

  private replay<T>(key: string): ApiResponse<T> {
    const file = path.join(FIXTURES, fileNameFor(key));
    if (!fs.existsSync(file)) {
      throw new Error(`MODE=replay: no saved response for "${key}" (expected ${path.relative(process.cwd(), file)}). Run once with MODE=record.`);
    }
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as SavedResponse;
    this.logger.add({ timestamp: new Date().toISOString(), method: 'GET', url: `${env.baseURL}${key.replace(/^GET /, '')} (replay)`, status: saved.status, durationMs: 0, responseBody: saved.body });
    return { status: saved.status, body: saved.body as T, headers: { 'content-type': saved.contentType }, durationMs: 0, url: key, method: 'GET' };
  }

  private save(key: string, res: ApiResponse<unknown>): void {
    fs.mkdirSync(FIXTURES, { recursive: true });
    const saved: SavedResponse = { request: key, status: res.status, contentType: res.headers['content-type'] ?? '', body: res.body, recordedAt: new Date().toISOString() };
    fs.writeFileSync(path.join(FIXTURES, fileNameFor(key)), JSON.stringify(saved, null, 2));
  }
}

function parseBody(text: string, contentType: string): unknown {
  if (contentType.includes('json') || /^\s*[{[]/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      /* fall through: keep text */
    }
  }
  return text;
}

/** "GET /stats/v1/rankings/batsmen?formatType=odi" -> "GET_stats_v1_rankings_batsmen__formatType-odi.json" */
export function fileNameFor(key: string): string {
  return key.replace(/^GET /, 'GET').replace(/ #nokey$/, '__nokey').replace(/\?/g, '__').replace(/=/g, '-').replace(/[/&]/g, '_') + '.json';
}
