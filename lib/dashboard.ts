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
