export const THEMES = [
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    description: "深蓝夜色与霓虹紫",
    source: "folke/tokyonight.nvim",
    url: "https://github.com/folke/tokyonight.nvim",
    swatches: ["#1a1b26", "#7aa2f7", "#bb9af7"],
    dark: true,
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    description: "柔和低对比的粉彩",
    source: "catppuccin/catppuccin",
    url: "https://github.com/catppuccin/catppuccin",
    swatches: ["#1e1e2e", "#cba6f7", "#89dceb"],
    dark: true,
  },
  {
    id: "rose-pine",
    name: "Rosé Pine",
    description: "克制优雅的玫瑰灰",
    source: "rose-pine/neovim",
    url: "https://github.com/rose-pine/neovim",
    swatches: ["#191724", "#ebbcba", "#c4a7e7"],
    dark: true,
  },
  {
    id: "nord",
    name: "Nord",
    description: "清爽安静的极地蓝",
    source: "nordtheme/nord",
    url: "https://github.com/nordtheme/nord",
    swatches: ["#2e3440", "#88c0d0", "#b48ead"],
    dark: true,
  },
  {
    id: "github",
    name: "GitHub",
    description: "明亮简洁的 GitHub 风格",
    source: "primer/github-vscode-theme",
    url: "https://github.com/primer/github-vscode-theme",
    swatches: ["#ffffff", "#0969da", "#8250df"],
    dark: false,
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "tokyo-night";
export const THEME_STORAGE_KEY = "githubtrend-theme";
export const LEGACY_THEME_STORAGE_KEYS = ["repotide-theme", "starscope-theme"] as const;
// Kept as a compatibility alias for older imports during the rename.
export const LEGACY_THEME_STORAGE_KEY = LEGACY_THEME_STORAGE_KEYS[0];

export function isThemeId(value: string | null): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function getThemeInitializationScript(): string {
  const ids = JSON.stringify(THEMES.map((theme) => theme.id));
  return `(() => { try { const key = ${JSON.stringify(THEME_STORAGE_KEY)}; const saved = localStorage.getItem(key); const allowed = ${ids}; const legacyKeys = ${JSON.stringify(LEGACY_THEME_STORAGE_KEYS)}; const legacy = legacyKeys.map((legacyKey) => localStorage.getItem(legacyKey)).find((value) => allowed.includes(value)); const theme = allowed.includes(saved) ? saved : legacy || ${JSON.stringify(DEFAULT_THEME)}; document.documentElement.dataset.theme = theme; localStorage.setItem(key, theme); } catch { document.documentElement.dataset.theme = ${JSON.stringify(DEFAULT_THEME)}; } })();`;
}
