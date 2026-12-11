import * as cheerio from "cheerio";
import { cacheTrending, readLatestTrendingCache, readTrendingCache } from "./db";
import { outboundFetch } from "./network";
import type { Period, TrendingItem, TrendingResponse } from "./types";

type TrendingResult = Omit<TrendingResponse, "stale"> & { stale?: boolean };

const PERIOD_TTL_MS = 60 * 60 * 1000;
const PERIOD_WORD: Record<Period, string> = {
  daily: "today",
  weekly: "this week",
  monthly: "this month",
};
const pendingTrending = new Map<string, Promise<TrendingResult>>();

function parseNumber(raw: string): number {
  return Number(raw.replace(/[^0-9]/g, "")) || 0;
}

export function parseTrendingHtml(html: string): TrendingItem[] {
  const $ = cheerio.load(html);
  const items: TrendingItem[] = [];
  $("article.Box-row").each((_, element) => {
    const row = $(element);
    let href = "";
    row.find("h2 a[href]").each((__, anchor) => {
      const candidate = ($(anchor).attr("href") || "").trim();
      const parts = candidate.split("/").filter(Boolean);
      if (!href && parts.length === 2) href = candidate;
    });
    const parts = href.split("/").filter(Boolean);
    if (parts.length !== 2) return;
    const [owner, name] = parts;
    const gainText = row.find("span.d-inline-block.float-sm-right").first().text();
    const periodWords = Object.values(PERIOD_WORD).join("|");
    const gainMatch = gainText.match(new RegExp(`([\\d,]+)\\s+stars?\\s+(?:${periodWords})`, "i"));
    const description = row.find("p.col-9").first().text().replace(/\s+/g, " ").trim();
    const language = row.find('[itemprop="programmingLanguage"]').first().text().trim() || null;
    const stars = parseNumber(row.find('a[href$="/stargazers"]').first().text());
    const forks = parseNumber(row.find('a[href$="/forks"]').first().text());
    items.push({
      fullName: `${owner}/${name}`,
      owner,
      name,
      description,
      language,
      stars,
      forks,
      gain: gainMatch ? parseNumber(gainMatch[1]) : null,
      avatarUrl: `https://github.com/${encodeURIComponent(owner)}.png?size=96`,
      url: `https://github.com/${owner}/${name}`,
    });
  });
  return items;
}

function trendingUrl(period: Period, language: string): string {
  const since = period === "daily" ? "daily" : period === "weekly" ? "weekly" : "monthly";
  if (!language || language.toLowerCase() === "all") {
    return `https://github.com/trending?since=${since}`;
  }
  return `https://github.com/trending/${encodeURIComponent(language.toLowerCase())}?since=${since}`;
}

export async function fetchTrending(period: Period, language: string): Promise<TrendingItem[]> {
  const response = await outboundFetch(trendingUrl(period, language), {
    headers: {
      "User-Agent": "GithubTrend/0.1 (local GitHub trending reader)",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.8",
    },
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`GitHub Trending 返回 HTTP ${response.status}`);
  const html = await response.text();
  const items = parseTrendingHtml(html);
  if (items.length === 0) throw new Error("GitHub Trending 页面中没有解析到项目");
  return items;
}

async function loadTrending(
  period: Period, normalizedLanguage: string, forceRefresh: boolean
): Promise<TrendingResult> {
  const cached = readTrendingCache(period, normalizedLanguage);
  const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;
  if (cached && !forceRefresh && age < PERIOD_TTL_MS) {
    return {
      items: cached.items, period, language: normalizedLanguage, fetchedAt: cached.fetchedAt,
      stale: false, source: "github-trending",
    };
  }

  try {
    const items = await fetchTrending(period, normalizedLanguage);
    const fetchedAt = new Date().toISOString();
    cacheTrending(period, normalizedLanguage, items, fetchedAt);
    return {
      items, period, language: normalizedLanguage, fetchedAt, stale: false,
      source: "github-trending",
    };
  } catch (error) {
    if (cached) {
      return {
        items: cached.items, period, language: normalizedLanguage, fetchedAt: cached.fetchedAt,
        stale: true, source: "github-trending",
      };
    }
    // The requested period has never been cached. Serving another period's
    // board (labelled through staleFrom) beats answering 502 and leaving the
    // tab empty until GitHub is reachable again.
    const fallback = readLatestTrendingCache(normalizedLanguage, period);
    if (fallback) {
      return {
        items: fallback.items, period, language: normalizedLanguage,
        fetchedAt: fallback.fetchedAt, stale: true, source: "github-trending",
        staleFrom: fallback.period as Period,
      };
    }
    throw error;
  }
}

export async function getTrending(
  period: Period, language: string, forceRefresh = false
): Promise<TrendingResult> {
  const normalizedLanguage = language?.trim().toLowerCase() || "all";
  const key = `${period}:${normalizedLanguage}`;
  if (!forceRefresh) {
    const pending = pendingTrending.get(key);
    if (pending) return pending;
  }

  const request = loadTrending(period, normalizedLanguage, forceRefresh);
  pendingTrending.set(key, request);
  try {
    return await request;
  } finally {
    if (pendingTrending.get(key) === request) pendingTrending.delete(key);
  }
}
