import type { Metadata } from "next";
import { ThemeRoot } from "@/components/theme-root";
import { getThemeInitializationScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "GithubTrend · GitHub 趋势速读",
  description: "查看 GitHub 今日、本周、本月涨星项目，并生成中文概览与 README 译文",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: getThemeInitializationScript() }} />
      </head>
      <body><ThemeRoot>{children}</ThemeRoot></body>
    </html>
  );
}
