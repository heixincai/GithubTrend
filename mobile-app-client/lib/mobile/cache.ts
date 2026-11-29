import type { Period, ReadmeResult, StoredRepo, TrendingItem, TrendingResponse } from "./types";

const PREFIX = "githubtrend.mobile.v1";
const BOARD_TTL_MS = 60 * 60 * 1000;
const README_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_LIMIT = 90;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = storage()?.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    const persisted = JSON.parse(JSON.stringify(value));
    storage()?.setItem(key, JSON.stringify(persisted));
  } catch {
    // Storage can be unavailable in private mode or when the quota is exhausted.
  }
}

function boardKey(period: Period, language: string): string {
  return `${PREFIX}.board.${period}.${language || "all"}`;
}

function readmeKey(fullName: string): string {
  return `${PREFIX}.readme.${fullName.toLowerCase()}`;
}

export function readBoard(period: Period, language: string): TrendingResponse | null {
  return readJson<TrendingResponse>(boardKey(period, language));
}

export function saveBoard(response: TrendingResponse): void {
  writeJson(boardKey(response.period, response.language), response);
}

export function readReadme(fullName: string): ReadmeResult | null {
  return readJson<ReadmeResult>(readmeKey(fullName));
}

export function saveReadme(readme: ReadmeResult): void {
  writeJson(readmeKey(readme.fullName), readme);
}

export function rememberRepos(items: TrendingItem[], fetchedAt: string): void {
  const index = readJson<Record<string, StoredRepo>>(`${PREFIX}.repos`) || {};
  for (const item of items) index[item.fullName.toLowerCase()] = { ...item, fetchedAt };
  const entries = Object.entries(index).sort((a, b) => b[1].fetchedAt.localeCompare(a[1].fetchedAt));
  writeJson(`${PREFIX}.repos`, Object.fromEntries(entries.slice(0, CACHE_LIMIT)));
}

export function readRepo(fullName: string): StoredRepo | null {
  return readJson<Record<string, StoredRepo>>(`${PREFIX}.repos`)?.[fullName.toLowerCase()] || null;
}

export function readRawRepo(fullName: string): StoredRepo | null {
  return readRepo(fullName);
}

export function readFavoriteIds(): string[] {
  return readJson<string[]>(`${PREFIX}.favorites`) || [];
}

export function saveFavoriteIds(ids: string[]): void {
  writeJson(`${PREFIX}.favorites`, [...new Set(ids)]);
}

export function readOverview(fullName: string): string | null {
  return readJson<Record<string, string>>(`${PREFIX}.overviews`)?.[fullName.toLowerCase()] || null;
}

export function saveOverview(fullName: string, content: string): void {
  const all = readJson<Record<string, string>>(`${PREFIX}.overviews`) || {};
  all[fullName.toLowerCase()] = content;
  writeJson(`${PREFIX}.overviews`, all);
}

export function readTranslation(cacheKey: string): string | null {
  return readJson<Record<string, string>>(`${PREFIX}.translations`)?.[cacheKey] || null;
}

export function saveTranslation(cacheKey: string, content: string): void {
  const all = readJson<Record<string, string>>(`${PREFIX}.translations`) || {};
  all[cacheKey] = content;
  writeJson(`${PREFIX}.translations`, all);
}

export function readBlock(cacheKey: string): string | null {
  return readJson<Record<string, string>>(`${PREFIX}.translationBlocks`)?.[cacheKey] || null;
}

export function saveBlock(cacheKey: string, content: string): void {
  const all = readJson<Record<string, string>>(`${PREFIX}.translationBlocks`) || {};
  all[cacheKey] = content;
  writeJson(`${PREFIX}.translationBlocks`, all);
}

export const MOBILE_CACHE = {
  boardTtl: BOARD_TTL_MS,
  readmeTtl: README_TTL_MS,
};
