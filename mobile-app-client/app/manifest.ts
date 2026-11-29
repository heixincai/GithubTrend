import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GithubTrend · GitHub 趋势速读",
    short_name: "GithubTrend",
    description: "查看 GitHub 今日、本周、本月涨星项目，并生成中文概览与 README 译文",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#1a1b26",
    theme_color: "#1a1b26",
    lang: "zh-CN",
    categories: ["developer", "productivity"],
    icons: [
      { src: "/githubtrend-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/githubtrend-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/githubtrend-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
