import type { Metadata } from "next";
import { ThemeRoot } from "@/components/theme-root";
import { getThemeInitializationScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "RepoTide · 开源潮汐",
  description: "发现 GitHub 上正在升温的开源项目",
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
