import type { Metadata, Viewport } from "next";
import { MobileInstallHint } from "@/components/mobile-install-hint";
import { ThemeRoot } from "@/components/theme-root";
import { getThemeInitializationScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "GithubTrend · GitHub 趋势速读",
  description: "查看 GitHub 今日、本周、本月涨星项目，并生成中文概览与 README 译文",
  applicationName: "GithubTrend",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GithubTrend",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1a1b26",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: getThemeInitializationScript() }} />
      </head>
      <body><ThemeRoot>{children}<MobileInstallHint /></ThemeRoot></body>
    </html>
  );
}
