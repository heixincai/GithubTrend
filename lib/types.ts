export type Period = "daily" | "weekly" | "monthly";
export type AIProvider = "openai" | "ollama";

export interface TrendingItem {
  fullName: string;
  owner: string;
  name: string;
  description: string;
  language: string | null;
  stars: number;
  forks: number;
  gain: number | null;
  avatarUrl: string;
  url: string;
}

export interface TrendingResponse {
  items: TrendingItem[];
  period: Period;
  language: string;
  fetchedAt: string;
  stale: boolean;
  /** Period whose cached board is being shown when this board could not be fetched. */
  staleFrom?: Period;
  source: "github-trending";
  overviews?: Record<string, string>;
}

export interface RepoDetail extends TrendingItem {
  defaultBranch?: string | null;
  topics?: string[];
  license?: string | null;
  officialGain?: number | null;
  officialPeriod?: Period | null;
}

export interface ProviderConfig {
  provider: AIProvider;
  baseUrl: string;
  model: string;
  apiKey: string;
  githubToken: string;
}

export interface PublicSettings {
  provider: AIProvider;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  hasGithubToken: boolean;
  aiConfigured: boolean;
  proxyUrl: string;
  proxyAuto: boolean;
}

export interface ReadmeResult {
  fullName: string;
  content: string;
  sourceUrl: string;
  sha: string;
  fetchedAt: string;
  stale: boolean;
}
