import type { AIProvider, Period, PublicSettings, TrendingItem } from "@/lib/types";

export type { AIProvider, Period, PublicSettings, ReadmeResult, RepoDetail, TrendingItem, TrendingResponse } from "@/lib/types";

export interface StoredRepo extends TrendingItem {
  fetchedAt: string;
}

export interface MobileSettings extends PublicSettings {
  apiKey: string;
  githubToken: string;
}

export interface MobileOverviewResponse {
  overview?: string;
  cached?: boolean;
  error?: string;
  code?: string;
}

export interface MobileTranslationEvent {
  type: "chunk" | "done" | "error";
  content?: string;
  error?: string;
}

export type { AIProvider as Provider, Period as MobilePeriod, PublicSettings as Public };
