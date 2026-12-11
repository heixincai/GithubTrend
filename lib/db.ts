import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AIProvider, ProviderConfig, TrendingItem } from "./types";

const DATA_DIR =
  process.env.GITHUBTREND_DATA_DIR ||
  process.env.REPOTIDE_DATA_DIR ||
  process.env.STARSCOPE_DATA_DIR ||
  path.join(process.cwd(), "data");
mkdirSync(DATA_DIR, { recursive: true });

const globalForDb = globalThis as unknown as { githubTrendDb?: DatabaseSync };
const dataFile = path.join(DATA_DIR, "githubtrend.db");
const legacyDataFiles = [
  path.join(DATA_DIR, "repotide.db"),
  path.join(DATA_DIR, "starscope.db"),
];
const existingDataFile = [dataFile, ...legacyDataFiles].find(existsSync);
const databaseFile = existingDataFile || dataFile;
const db = globalForDb.githubTrendDb ?? new DatabaseSync(databaseFile);
if (!globalForDb.githubTrendDb) globalForDb.githubTrendDb = db;

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trending_cache (
    period TEXT NOT NULL,
    language TEXT NOT NULL,
    payload TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    PRIMARY KEY (period, language)
  );
  CREATE TABLE IF NOT EXISTS repos (
    full_name TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    language TEXT,
    stars INTEGER NOT NULL DEFAULT 0,
    forks INTEGER NOT NULL DEFAULT 0,
    avatar_url TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS readmes (
    full_name TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    sha TEXT NOT NULL,
    source_url TEXT NOT NULL,
    fetched_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ai_artifacts (
    kind TEXT NOT NULL,
    cache_key TEXT NOT NULL,
    full_name TEXT NOT NULL,
    content TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (kind, cache_key)
  );
  CREATE TABLE IF NOT EXISTS favorites (
    full_name TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS star_snapshots (
    full_name TEXT NOT NULL,
    snapshot_day TEXT NOT NULL,
    stars INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (full_name, snapshot_day)
  );
`);

function getSettingRaw(key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

function setSettingRaw(key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, new Date().toISOString());
}

export function getProviderConfig(): ProviderConfig {
  const provider = (getSettingRaw("ai.provider") || "openai") as AIProvider;
  return {
    provider: provider === "ollama" ? "ollama" : "openai",
    baseUrl: getSettingRaw("ai.baseUrl") || (provider === "ollama" ? "http://127.0.0.1:11434" : "https://api.openai.com/v1"),
    model: getSettingRaw("ai.model") || (provider === "ollama" ? "qwen2.5:7b" : "gpt-4.1-mini"),
    apiKey: getSettingRaw("ai.apiKey") || "",
    githubToken: getSettingRaw("github.token") || "",
  };
}

export function saveProviderConfig(update: {
  provider?: AIProvider;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
  githubToken?: string;
  clearApiKey?: boolean;
  clearGithubToken?: boolean;
}): void {
  if (update.provider) setSettingRaw("ai.provider", update.provider);
  if (update.baseUrl !== undefined) setSettingRaw("ai.baseUrl", update.baseUrl.trim());
  if (update.model !== undefined) setSettingRaw("ai.model", update.model.trim());
  if (update.clearApiKey) setSettingRaw("ai.apiKey", "");
  else if (update.apiKey !== undefined) setSettingRaw("ai.apiKey", update.apiKey.trim());
  if (update.clearGithubToken) setSettingRaw("github.token", "");
  else if (update.githubToken !== undefined) setSettingRaw("github.token", update.githubToken.trim());
}

export function getProxyConfig(): { url: string; auto: boolean } | null {
  const url = getSettingRaw("network.proxyUrl");
  return url ? { url, auto: getSettingRaw("network.proxyAuto") === "1" } : null;
}

export function saveProxyConfig(url: string, auto: boolean): void {
  setSettingRaw("network.proxyUrl", url);
  setSettingRaw("network.proxyAuto", url && auto ? "1" : "0");
}

export function getPublicSettings() {
  const config = getProviderConfig();
  const proxy = getProxyConfig();
  return {
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model,
    hasApiKey: Boolean(config.apiKey),
    hasGithubToken: Boolean(config.githubToken),
    aiConfigured: config.provider === "ollama" || Boolean(config.apiKey),
    proxyUrl: proxy?.url ?? "",
    proxyAuto: Boolean(proxy?.auto),
  };
}

export function cacheTrending(period: string, language: string, items: TrendingItem[], fetchedAt: string): void {
  const save = db.prepare(
    `INSERT INTO trending_cache (period, language, payload, fetched_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(period, language) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`
  );
  save.run(period, language, JSON.stringify(items), fetchedAt);
  const now = new Date().toISOString();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
  const upsertRepo = db.prepare(
    `INSERT INTO repos (full_name, owner, name, description, language, stars, forks, avatar_url, url, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(full_name) DO UPDATE SET
       description = excluded.description, language = excluded.language, stars = excluded.stars,
       forks = excluded.forks, avatar_url = excluded.avatar_url, url = excluded.url, updated_at = excluded.updated_at`
  );
  const snapshot = db.prepare(
    `INSERT INTO star_snapshots (full_name, snapshot_day, stars, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(full_name, snapshot_day) DO UPDATE SET stars = excluded.stars, created_at = excluded.created_at`
  );
  for (const item of items) {
    upsertRepo.run(
      item.fullName, item.owner, item.name, item.description, item.language,
      item.stars, item.forks, item.avatarUrl, item.url, now
    );
    snapshot.run(item.fullName, day, item.stars, now);
  }
}

export function readTrendingCache(period: string, language: string): {
  items: TrendingItem[];
  fetchedAt: string;
} | null {
  const row = db.prepare(
    "SELECT payload, fetched_at FROM trending_cache WHERE period = ? AND language = ?"
  ).get(period, language) as { payload: string; fetched_at: string } | undefined;
  if (!row) return null;
  try {
    return { items: JSON.parse(row.payload) as TrendingItem[], fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}

/**
 * Newest cached board for a language across the other periods. Used as a last
 * resort when the requested period has no cache row at all and GitHub is
 * unreachable, so the view degrades to stale data instead of an error.
 */
export function readLatestTrendingCache(
  language: string, excludePeriod = ""
): { period: string; items: TrendingItem[]; fetchedAt: string } | null {
  const row = db.prepare(
    `SELECT period, payload, fetched_at FROM trending_cache
     WHERE language = ? AND period <> ?
     ORDER BY fetched_at DESC LIMIT 1`
  ).get(language, excludePeriod) as { period: string; payload: string; fetched_at: string } | undefined;
  if (!row) return null;
  try {
    const items = JSON.parse(row.payload) as TrendingItem[];
    if (items.length === 0) return null;
    return { period: row.period, items, fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}

export function saveReadme(fullName: string, content: string, sha: string, sourceUrl: string, fetchedAt: string): void {
  db.prepare(
    `INSERT INTO readmes (full_name, content, sha, source_url, fetched_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(full_name) DO UPDATE SET content = excluded.content, sha = excluded.sha,
       source_url = excluded.source_url, fetched_at = excluded.fetched_at`
  ).run(fullName, content, sha, sourceUrl, fetchedAt);
}

export function readReadme(fullName: string): {
  content: string;
  sha: string;
  sourceUrl: string;
  fetchedAt: string;
} | null {
  const row = db.prepare(
    "SELECT content, sha, source_url, fetched_at FROM readmes WHERE full_name = ?"
  ).get(fullName) as { content: string; sha: string; source_url: string; fetched_at: string } | undefined;
  if (!row) return null;
  return { content: row.content, sha: row.sha, sourceUrl: row.source_url, fetchedAt: row.fetched_at };
}

export function getArtifact(kind: string, cacheKey: string): string | null {
  const row = db.prepare("SELECT content FROM ai_artifacts WHERE kind = ? AND cache_key = ?")
    .get(kind, cacheKey) as { content: string } | undefined;
  return row?.content ?? null;
}

export function saveArtifact(
  kind: string, cacheKey: string, fullName: string, content: string,
  provider: string, model: string
): void {
  db.prepare(
    `INSERT INTO ai_artifacts (kind, cache_key, full_name, content, provider, model, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(kind, cache_key) DO UPDATE SET content = excluded.content, created_at = excluded.created_at`
  ).run(kind, cacheKey, fullName, content, provider, model, new Date().toISOString());
}

export function getLatestOverviews(fullNames: string[]): Record<string, string> {
  if (fullNames.length === 0) return {};
  const placeholders = fullNames.map(() => "?").join(", ");
  const rows = db.prepare(
    `SELECT full_name, content FROM ai_artifacts
     WHERE kind = 'overview' AND full_name IN (${placeholders})
     ORDER BY created_at DESC`
  ).all(...fullNames) as Array<{ full_name: string; content: string }>;
  const overviews: Record<string, string> = {};
  for (const row of rows) {
    if (!overviews[row.full_name]) overviews[row.full_name] = row.content;
  }
  return overviews;
}

export function toggleFavorite(fullName: string, favorite: boolean): void {
  if (favorite) {
    db.prepare("INSERT OR IGNORE INTO favorites (full_name, created_at) VALUES (?, ?)")
      .run(fullName, new Date().toISOString());
  } else {
    db.prepare("DELETE FROM favorites WHERE full_name = ?").run(fullName);
  }
}

export function getFavoriteNames(): string[] {
  const rows = db.prepare("SELECT full_name FROM favorites ORDER BY created_at DESC").all() as { full_name: string }[];
  return rows.map((row) => row.full_name);
}

export function getFavoriteRepos(): TrendingItem[] {
  const rows = db.prepare(
    `SELECT r.full_name, r.owner, r.name, r.description, r.language, r.stars, r.forks,
       r.avatar_url, r.url
     FROM favorites f JOIN repos r ON r.full_name = f.full_name
     ORDER BY f.created_at DESC`
  ).all() as Array<{
    full_name: string; owner: string; name: string; description: string; language: string | null;
    stars: number; forks: number; avatar_url: string; url: string;
  }>;
  return rows.map((row) => ({
    fullName: row.full_name, owner: row.owner, name: row.name, description: row.description,
    language: row.language, stars: row.stars, forks: row.forks, gain: null,
    avatarUrl: row.avatar_url, url: row.url,
  }));
}

export function getRepo(fullName: string): TrendingItem | null {
  const row = db.prepare(
    `SELECT full_name, owner, name, description, language, stars, forks, avatar_url, url
     FROM repos WHERE full_name = ?`
  ).get(fullName) as {
    full_name: string; owner: string; name: string; description: string; language: string | null;
    stars: number; forks: number; avatar_url: string; url: string;
  } | undefined;
  if (!row) return null;
  return {
    fullName: row.full_name, owner: row.owner, name: row.name, description: row.description,
    language: row.language, stars: row.stars, forks: row.forks, gain: null,
    avatarUrl: row.avatar_url, url: row.url,
  };
}

export function getOfficialGain(fullName: string): { gain: number | null; period: string | null } {
  const rows = db.prepare("SELECT period, payload FROM trending_cache").all() as {
    period: string; payload: string;
  }[];
  for (const row of rows) {
    try {
      const items = JSON.parse(row.payload) as TrendingItem[];
      const item = items.find((candidate) => candidate.fullName === fullName);
      if (item?.gain != null) return { gain: item.gain, period: row.period };
    } catch {
      // Ignore an invalid cache row and continue searching.
    }
  }
  return { gain: null, period: null };
}

export function getDatabase(): DatabaseSync {
  return db;
}
