import { Capacitor, CapacitorHttp, type HttpOptions } from "@capacitor/core";
import { MOBILE_CACHE, readBoard, readReadme, readRepo, rememberRepos, saveBoard, saveReadme } from "./cache";
import { serializeNativeResponseData } from "./ai-response";
import type { Period, PublicSettings, ReadmeResult, RepoDetail, StoredRepo, TrendingItem, TrendingResponse } from "./types";

const githubHeaders = (token = ""): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});


/**
 * Capacitor's global fetch patch handles Android CORS, but explicit native
 * requests keep this client independent of WebView fetch behavior.
 */
async function nativeRequest(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await nativeFetch(url, init);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "网络请求失败";
    throw new Error(`无法连接 GitHub。请检查网络后重试。${detail ? `（${detail}）` : ""}`);
  }
}

export async function nativeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("CapacitorHttp")) {
    return fetch(url, init);
  }
  const options: HttpOptions = {
    url,
    method: init.method || "GET",
    headers: Object.fromEntries(new Headers(init.headers).entries()),
    responseType: "text",
    connectTimeout: 30_000,
    readTimeout: 120_000,
  };
  if (init.body != null) {
    options.data = typeof init.body === "string" ? init.body : await new Response(init.body).text();
  }
  const result = await CapacitorHttp.request(options);
  const headers = new Headers();
  for (const [key, value] of Object.entries(result.headers || {})) {
    if (value != null) headers.set(key, String(value));
  }
  return new Response(serializeNativeResponseData(result.data), {
    status: result.status,
    headers,
  });
}

function parseNumber(raw: string): number {
  return Number(raw.replace(/[^0-9]/g, "")) || 0;
}

const PERIOD_WORD: Record<Period, string> = {
  daily: "today",
  weekly: "this week",
  monthly: "this month",
};

export function parseTrendingHtml(html: string): TrendingItem[] {
  const document = new DOMParser().parseFromString(html, "text/html");
  const items: TrendingItem[] = [];
  for (const element of Array.from(document.querySelectorAll("article.Box-row"))) {
    let href = "";
    for (const anchor of Array.from(element.querySelectorAll("h2 a[href]"))) {
      const candidate = (anchor.getAttribute("href") || "").trim();
      const parts = candidate.split("/").filter(Boolean);
      if (!href && parts.length === 2) href = candidate;
    }
    const parts = href.split("/").filter(Boolean);
    if (parts.length !== 2) continue;
    const [owner, name] = parts;
    const gainText = element.querySelector("span.d-inline-block.float-sm-right")?.textContent || "";
    const periodWords = Object.values(PERIOD_WORD).join("|");
    const gainMatch = gainText.match(new RegExp(`([\\d,]+)\\s+stars?\\s+(?:${periodWords})`, "i"));
    const description = element.querySelector("p.col-9")?.textContent?.replace(/\s+/g, " ").trim() || "";
    const language = element.querySelector('[itemprop="programmingLanguage"]')?.textContent?.trim() || null;
    const stars = parseNumber(element.querySelector('a[href$="/stargazers"]')?.textContent || "");
    const forks = parseNumber(element.querySelector('a[href$="/forks"]')?.textContent || "");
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
  }
  return items;
}

function trendingUrl(period: Period, language: string): string {
  if (!language || language.toLowerCase() === "all") return `https://github.com/trending?since=${period}`;
  return `https://github.com/trending/${encodeURIComponent(language.toLowerCase())}?since=${period}`;
}

export async function loadTrending(period: Period, language: string, force = false): Promise<TrendingResponse> {
  const normalizedLanguage = language?.trim().toLowerCase() || "all";
  const cached = readBoard(period, normalizedLanguage);
  const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;
  if (cached && !force && age < MOBILE_CACHE.boardTtl) return { ...cached, stale: false };

  try {
    const response = await nativeRequest(trendingUrl(period, normalizedLanguage), {
      headers: { Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.8" },
    });
    if (!response.ok) throw new Error(`GitHub Trending 返回 HTTP ${response.status}`);
    const items = parseTrendingHtml(await response.text());
    if (items.length === 0) throw new Error("GitHub Trending 页面中没有解析到项目");
    const payload: TrendingResponse = {
      items,
      period,
      language: normalizedLanguage,
      fetchedAt: new Date().toISOString(),
      stale: false,
      source: "github-trending",
    };
    saveBoard(payload);
    rememberRepos(items, payload.fetchedAt);
    return payload;
  } catch (cause) {
    if (cached) return { ...cached, stale: true };
    throw cause;
  }
}

export function getCachedRepo(fullName: string): StoredRepo | null {
  return readRepo(fullName);
}

export function rememberRepoFromUrl(fullName: string): StoredRepo | null {
  const match = fullName.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (!match) return null;
  const [, owner, name] = match;
  const stored: TrendingItem = {
    fullName: `${owner}/${name}`,
    owner,
    name,
    description: "",
    language: null,
    stars: 0,
    forks: 0,
    gain: null,
    avatarUrl: `https://github.com/${encodeURIComponent(owner)}.png?size=96`,
    url: `https://github.com/${owner}/${name}`,
  };
  rememberRepos([stored], new Date().toISOString());
  return readRepo(fullName);
}

export async function loadRepo(fullName: string, githubToken = ""): Promise<RepoDetail> {
  const cached = readRepo(fullName);
  if (!cached) throw new Error("本地尚无该仓库的榜单信息，请先刷新趋势榜");
  try {
    const response = await nativeRequest(`https://api.github.com/repos/${fullName}`, {
      headers: githubHeaders(githubToken),
    });
    if (!response.ok) throw new Error(`GitHub API 返回 HTTP ${response.status}`);
    const detail = (await response.json()) as {
      default_branch?: string;
      topics?: string[];
      license?: { spdx_id?: string | null } | null;
      stargazers_count?: number;
      forks_count?: number;
      description?: string | null;
      language?: string | null;
      html_url?: string;
    };
    return {
      ...cached,
      description: detail.description || cached.description,
      language: detail.language || cached.language,
      stars: detail.stargazers_count ?? cached.stars,
      forks: detail.forks_count ?? cached.forks,
      url: detail.html_url || cached.url,
      defaultBranch: detail.default_branch || null,
      topics: detail.topics || [],
      license: detail.license?.spdx_id || null,
      officialGain: cached.gain,
      officialPeriod: null,
    };
  } catch {
    return { ...cached, officialGain: cached.gain, officialPeriod: null };
  }
}

function hash(content: string): string {
  let value = 2166136261;
  for (let i = 0; i < content.length; i++) {
    value ^= content.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0).toString(16);
}

export async function loadReadme(fullName: string, githubToken = "", force = false): Promise<ReadmeResult> {
  const cached = readReadme(fullName);
  const age = cached ? Date.now() - new Date(cached.fetchedAt).getTime() : Infinity;
  if (cached && !force && age < MOBILE_CACHE.readmeTtl) return { ...cached, stale: false };
  try {
    const response = await nativeRequest(`https://api.github.com/repos/${fullName}/readme`, {
      headers: { ...githubHeaders(githubToken), Accept: "application/vnd.github.raw+json" },
    });
    if (!response.ok) throw new Error(`GitHub README 返回 HTTP ${response.status}`);
    const content = await response.text();
    if (!content.trim()) throw new Error("该仓库没有可读取的 README");
    const payload: ReadmeResult = {
      fullName,
      content,
      sourceUrl: `https://github.com/${fullName}`,
      sha: hash(content),
      fetchedAt: new Date().toISOString(),
      stale: false,
    };
    saveReadme(payload);
    return payload;
  } catch (cause) {
    if (cached) return { ...cached, stale: true };
    throw cause;
  }
}

export function publicSettingsFromStorage(): PublicSettings {
  try {
    const raw = window.localStorage.getItem("githubtrend.mobile.v1.settings");
    const saved = raw ? JSON.parse(raw) as Partial<PublicSettings> : {};
    const apiKey = Boolean(saved.hasApiKey);
    return {
      provider: saved.provider === "ollama" ? "ollama" : "openai",
      baseUrl: saved.baseUrl || "https://api.openai.com/v1",
      model: saved.model || "gpt-4.1-mini",
      hasApiKey: apiKey,
      hasGithubToken: Boolean(saved.hasGithubToken),
      aiConfigured: saved.provider === "ollama" || apiKey,
    };
  } catch {
    return {
      provider: "openai", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini",
      hasApiKey: false, hasGithubToken: false, aiConfigured: false,
    };
  }
}
