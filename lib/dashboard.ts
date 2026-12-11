import type { Period, TrendingResponse } from "./types";

export type BoardCache = Record<string, TrendingResponse>;

export function boardKey(period: Period, language: string): string {
  return `${period}:${language}`;
}

export function mergeBoard(
  boards: BoardCache, key: string, response: TrendingResponse
): BoardCache {
  const previous = boards[key];
  return {
    ...boards,
    [key]: {
      ...response,
      overviews: { ...previous?.overviews, ...response.overviews },
    },
  };
}

export function mergeOverviewCache(
  current: Record<string, string>, incoming?: Record<string, string>
): Record<string, string> {
  if (!incoming) return current;
  return { ...current, ...incoming };
}

export const BOARD_ATTEMPTS = 2;
export const BOARD_RETRY_DELAY_MS = 800;

export type BoardFetcher = (input: string) => Promise<Response>;

export function describeBoardError(cause: unknown): string {
  if (cause instanceof Error) {
    // A rejected fetch (dev server restarted, port closed) surfaces as a bare
    // "Failed to fetch"; name the likely cause instead of echoing it.
    if (cause.name === "TypeError" && /fetch/i.test(cause.message)) {
      return "无法连接 GithubTrend 服务，请确认本地服务仍在运行";
    }
    return cause.message;
  }
  return "榜单加载失败";
}

/**
 * Loads one board, retrying once after a short delay. A single transient
 * upstream timeout used to pin the board in an error state until the user hit
 * 重试, which is how "本周" stayed broken while the cached 今天 board kept
 * rendering.
 */
export async function requestBoard(
  fetcher: BoardFetcher, targetPeriod: Period, targetLanguage: string, force: boolean,
  options: { attempts?: number; delayMs?: number } = {}
): Promise<TrendingResponse & { error?: string }> {
  const attempts = options.attempts ?? BOARD_ATTEMPTS;
  const delayMs = options.delayMs ?? BOARD_RETRY_DELAY_MS;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetcher(
        `/api/trending?period=${targetPeriod}&language=${encodeURIComponent(targetLanguage)}${force ? "&refresh=1" : ""}`
      );
      const payload = (await response.json().catch(() => ({}))) as TrendingResponse & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || `榜单加载失败（HTTP ${response.status}）`);
      }
      return payload;
    } catch (cause) {
      lastError = cause;
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("榜单加载失败");
}
