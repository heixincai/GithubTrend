const COLORS: Record<string, string> = {
  TypeScript: "#3178c6", JavaScript: "#f1e05a", Python: "#3572A5", Rust: "#dea584",
  Go: "#00ADD8", Java: "#b07219", "C++": "#f34b7d", C: "#555555", Shell: "#89e051",
  HTML: "#e34c26", CSS: "#563d7c", Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516",
  PHP: "#4F5D95", Dart: "#00B4AB", Vue: "#41b883", Svelte: "#ff3e00", Jupyter: "#DA5B0B",
};

export function languageColor(language: string | null): string {
  if (!language) return "#8b949e";
  return COLORS[language] || "#8b949e";
}

export function LanguageBadge({ language }: { language: string | null }) {
  return (
    <span className="language-badge">
      <span className="language-dot" style={{ background: languageColor(language) }} />
      {language || "未标注"}
    </span>
  );
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("zh-CN", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}
