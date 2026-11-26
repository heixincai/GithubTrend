import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StarScope · 星野",
  description: "发现 GitHub 上正在升温的开源项目",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
