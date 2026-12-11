import type { AIProvider, MobileSettings, PublicSettings } from "./types";

const SETTINGS_KEY = "githubtrend.mobile.v1.settings";

export const PRESETS: Record<AIProvider, { baseUrl: string; model: string }> = {
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
  ollama: { baseUrl: "http://10.0.2.2:11434", model: "qwen2.5:7b" },
};

const DEFAULT_SETTINGS: MobileSettings = {
  provider: "openai",
  baseUrl: PRESETS.openai.baseUrl,
  model: PRESETS.openai.model,
  apiKey: "",
  githubToken: "",
  hasApiKey: false,
  hasGithubToken: false,
  aiConfigured: false,
  proxyUrl: "",
  proxyAuto: false,
};

export function loadSettings(): MobileSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || "{}") as Partial<MobileSettings>;
    const provider: AIProvider = saved.provider === "ollama" ? "ollama" : "openai";
    return normalizeSettings({
      ...DEFAULT_SETTINGS,
      ...saved,
      provider,
      baseUrl: saved.baseUrl || PRESETS[provider].baseUrl,
      model: saved.model || PRESETS[provider].model,
    });
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: MobileSettings): void {
  const normalized = normalizeSettings(settings);
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
}

export function normalizeSettings(settings: MobileSettings): MobileSettings {
  const apiKey = settings.apiKey.trim().replace(/^Bearer\s+/i, "").trim();
  const githubToken = settings.githubToken.trim();
  return {
    ...settings,
    baseUrl: settings.baseUrl.trim().replace(/\/+$/, ""),
    model: settings.model.trim(),
    apiKey,
    githubToken,
    hasApiKey: Boolean(apiKey),
    hasGithubToken: Boolean(githubToken),
    aiConfigured: settings.provider === "ollama" || Boolean(apiKey),
  };
}

export function publicSettings(settings: MobileSettings): PublicSettings {
  const normalized = normalizeSettings(settings);
  return {
    provider: normalized.provider,
    baseUrl: normalized.baseUrl,
    model: normalized.model,
    hasApiKey: normalized.hasApiKey,
    hasGithubToken: normalized.hasGithubToken,
    aiConfigured: normalized.aiConfigured,
    proxyUrl: normalized.proxyUrl,
    proxyAuto: normalized.proxyAuto,
  };
}

export const SETTINGS_STORAGE_KEY = SETTINGS_KEY;
